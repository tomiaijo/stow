from dataclasses import dataclass
from math import ceil, floor
from statistics import NormalDist

from stow_worker.config import RunSettings, holding_penalty_rate, safety_buffer_multiplier
from stow_worker.forecasting import ForecastSnapshot


_UNIT_SCALE = 1_000


@dataclass(frozen=True)
class OptimizerInput:
    sku: str
    supplier: str
    unit_cost: float
    case_pack: int
    moq: int
    available_units: int
    gross_margin_per_unit: float
    lead_time_days: int
    max_stock_days: int | None
    forecast: ForecastSnapshot


@dataclass(frozen=True)
class Recommendation:
    sku: str
    recommended_qty: int
    unit_cost: float
    spend: float
    projected_cover_days_after_order: float
    expected_margin_protected: float
    holding_penalty: float
    objective_value: float
    binding_reason: str
    reason: str
    explanation: dict[str, str | float | int | None]


@dataclass(frozen=True)
class _Candidate:
    qty: int
    spend: float
    expected_margin_protected: float
    holding_penalty: float
    objective_value: float
    projected_cover_days_after_order: float
    binding_reason: str


def optimize_recommendations(
    optimizer_inputs: list[OptimizerInput], settings: RunSettings
) -> list[Recommendation]:
    if not optimizer_inputs:
        return []

    from ortools.sat.python import cp_model

    model = cp_model.CpModel()
    quantity_vars: dict[int, object] = {}
    budget_terms: list[object] = []
    objective_terms: list[object] = []

    for input_index, input_record in enumerate(optimizer_inputs):
        max_qty = _max_order_quantity(input_record, settings)
        step = max(input_record.case_pack, 1)
        minimum_order_qty = _minimum_order_qty(input_record)
        order_qty = model.NewIntVar(0, max_qty, f"{input_index}_{input_record.sku}_qty")
        order_flag = model.NewBoolVar(f"{input_index}_{input_record.sku}_ordered")
        pack_count = model.NewIntVar(0, max_qty // step if step else 0, f"{input_index}_{input_record.sku}_packs")
        quantity_vars[input_index] = order_qty

        model.Add(order_qty == pack_count * step)
        model.Add(order_qty <= max_qty * order_flag)
        model.Add(order_qty >= minimum_order_qty * order_flag)

        protection_target = _protection_target(input_record, settings)
        shortage_units = max(0.0, protection_target - input_record.available_units)
        shortage_units_scaled = int(round(shortage_units * _UNIT_SCALE))
        protected_units = model.NewIntVar(
            0,
            min(max_qty * _UNIT_SCALE, shortage_units_scaled),
            f"{input_index}_{input_record.sku}_protected",
        )
        model.Add(protected_units <= order_qty * _UNIT_SCALE)
        model.Add(protected_units <= shortage_units_scaled)

        excess_base_scaled = int(
            round((input_record.available_units - protection_target) * _UNIT_SCALE)
        )
        excess_upper_bound = max(
            0,
            int(round((input_record.available_units + max_qty - protection_target) * _UNIT_SCALE)),
        )
        excess_units = model.NewIntVar(
            0,
            excess_upper_bound,
            f"{input_index}_{input_record.sku}_excess",
        )
        model.Add(excess_units >= (order_qty * _UNIT_SCALE) + excess_base_scaled)

        budget_terms.append(int(round(input_record.unit_cost * 100)) * order_qty)
        objective_terms.append(
            int(round(input_record.gross_margin_per_unit * 100)) * protected_units
            - int(round(input_record.unit_cost * holding_penalty_rate(settings.risk_mode) * 100))
            * excess_units
        )

    model.Add(sum(budget_terms) <= int(round(settings.cash_budget * 100)))
    model.Maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5
    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("Optimization did not find a feasible recommendation set.")

    recommendations: list[Recommendation] = []
    budget_used = 0.0

    for input_index, input_record in enumerate(optimizer_inputs):
        chosen_candidate = _score_candidate(
            input_record,
            int(solver.Value(quantity_vars[input_index])),
            settings,
        )

        budget_used += chosen_candidate.spend
        recommendations.append(
            Recommendation(
                sku=input_record.sku,
                recommended_qty=chosen_candidate.qty,
                unit_cost=input_record.unit_cost,
                spend=round(chosen_candidate.spend, 2),
                projected_cover_days_after_order=round(
                    chosen_candidate.projected_cover_days_after_order, 1
                ),
                expected_margin_protected=round(
                    chosen_candidate.expected_margin_protected, 2
                ),
                holding_penalty=round(chosen_candidate.holding_penalty, 2),
                objective_value=round(chosen_candidate.objective_value, 2),
                binding_reason=chosen_candidate.binding_reason,
                reason=chosen_candidate.binding_reason,
                explanation={
                    "budget_used": round(budget_used, 2),
                    "current_cover_days": input_record.forecast.current_cover_days,
                    "expected_margin_protected": round(
                        chosen_candidate.expected_margin_protected, 2
                    ),
                    "projected_stockout_date_if_no_order": (
                        input_record.forecast.projected_stockout_date_if_no_order.isoformat()
                        if input_record.forecast.projected_stockout_date_if_no_order
                        else None
                    ),
                    "stockout_risk": input_record.forecast.stockout_risk,
                },
            )
        )

    recommendations.sort(key=lambda recommendation: recommendation.objective_value, reverse=True)
    return recommendations


def _max_order_quantity(input_record: OptimizerInput, settings: RunSettings) -> int:
    shortage_target = max(0.0, _protection_target(input_record, settings) - input_record.available_units)
    avg_daily_demand = input_record.forecast.demand_mean / max(
        input_record.forecast.protection_window_days, 1
    )
    cover_cap_days = (
        max(input_record.max_stock_days, 0)
        if input_record.max_stock_days is not None
        else max(
            input_record.forecast.protection_window_days * 2,
            30,
        )
    )
    max_stock_target = max(0.0, (avg_daily_demand * cover_cap_days) - input_record.available_units)
    upper_bound = (
        min(shortage_target, max_stock_target)
        if input_record.max_stock_days is not None
        else max(shortage_target, max_stock_target)
    )
    if upper_bound <= 0:
        return 0

    step = max(input_record.case_pack, 1)
    minimum_qty = _minimum_order_qty(input_record)
    if input_record.max_stock_days is not None:
        maximum_qty = int(floor(max_stock_target / step) * step)
        return maximum_qty if maximum_qty >= minimum_qty else 0

    return _round_up(max(upper_bound, minimum_qty), step)


def _minimum_order_qty(input_record: OptimizerInput) -> int:
    return _round_up(max(input_record.moq, input_record.case_pack, 1), max(input_record.case_pack, 1))


def _protection_target(input_record: OptimizerInput, settings: RunSettings) -> float:
    risk_buffer = _service_level_buffer(settings)
    return input_record.forecast.demand_mean + (input_record.forecast.demand_std * risk_buffer)


def _score_candidate(
    input_record: OptimizerInput, qty: int, settings: RunSettings
) -> _Candidate:
    protection_target = _protection_target(input_record, settings)
    shortage_without_order = max(0.0, protection_target - input_record.available_units)
    shortage_with_order = max(
        0.0, protection_target - (input_record.available_units + qty)
    )
    protected_units = shortage_without_order - shortage_with_order
    excess_units = max(
        0.0, (input_record.available_units + qty) - protection_target
    )

    expected_margin_protected = protected_units * input_record.gross_margin_per_unit
    holding_penalty = (
        excess_units * input_record.unit_cost * holding_penalty_rate(settings.risk_mode)
    )
    spend = qty * input_record.unit_cost
    objective_value = expected_margin_protected - holding_penalty
    daily_demand = input_record.forecast.demand_mean / max(
        input_record.forecast.protection_window_days, 1
    )
    projected_cover_days = (
        (input_record.available_units + qty) / daily_demand if daily_demand > 0 else 999.0
    )

    if qty == 0 and shortage_without_order <= 0:
        binding_reason = "Current stock already covers the protection window."
    elif qty == 0:
        binding_reason = "Budget is better spent on higher-return SKUs."
    elif qty == _minimum_order_qty(input_record):
        binding_reason = "MOQ and case pack set the first feasible order quantity."
    elif spend >= (settings.cash_budget * 0.4):
        binding_reason = "Cash budget keeps the recommendation focused on the highest-value units."
    else:
        binding_reason = "Order quantity covers the projected shortage across the protection window."

    return _Candidate(
        qty=qty,
        spend=spend,
        expected_margin_protected=expected_margin_protected,
        holding_penalty=holding_penalty,
        objective_value=objective_value,
        projected_cover_days_after_order=projected_cover_days,
        binding_reason=binding_reason,
    )


def _round_up(value: float, step: int) -> int:
    if value <= 0:
        return 0
    return int(ceil(value / step) * step)


def _service_level_buffer(settings: RunSettings) -> float:
    service_level = min(max(settings.target_service_level, 0.5), 0.9999)
    service_level_z_score = min(max(NormalDist().inv_cdf(service_level), 0.0), 4.0)

    # Keep risk mode meaningful as a minimum safety posture while the explicit
    # service level drives higher protection targets and candidate scoring.
    return max(service_level_z_score, safety_buffer_multiplier(settings.risk_mode))
