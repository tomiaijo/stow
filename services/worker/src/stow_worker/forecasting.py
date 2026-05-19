from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from math import erf, sqrt
from statistics import mean, pstdev


@dataclass(frozen=True)
class ForecastSnapshot:
    sku: str
    chosen_model: str
    protection_window_days: int
    demand_mean: float
    demand_std: float
    current_cover_days: float
    projected_stockout_date_if_no_order: date | None
    stockout_risk: float


ModelPredictor = Callable[[list[int]], float]


def select_forecast_model(
    series: list[tuple[date, int]],
    protection_window_days: int,
    *,
    sku: str = "unknown",
    on_hand_units: int = 0,
    inbound_units: int = 0,
    as_of_date: date | None = None,
) -> ForecastSnapshot:
    daily_values = _to_dense_daily_values(series)
    if not daily_values:
        return ForecastSnapshot(
            sku=sku,
            chosen_model="moving_average",
            protection_window_days=protection_window_days,
            demand_mean=0.0,
            demand_std=0.0,
            current_cover_days=0.0,
            projected_stockout_date_if_no_order=None,
            stockout_risk=0.0,
        )

    model_functions: dict[str, ModelPredictor] = {
        "seasonal_naive": _seasonal_naive,
        "moving_average": _moving_average,
        "croston": _croston,
    }
    errors = {
        name: _backtest_model(daily_values, predictor)
        for name, predictor in model_functions.items()
    }
    chosen_model = min(errors, key=lambda model_name: errors[model_name])
    predictor = model_functions[chosen_model]
    daily_forecast = predictor(daily_values)
    recent_window = daily_values[-min(14, len(daily_values)) :]
    residual_std = _backtest_residual_std(daily_values, predictor)

    demand_mean = round(max(daily_forecast, 0.0) * protection_window_days, 2)
    demand_std = round(max(residual_std, 0.1) * sqrt(max(protection_window_days, 1)), 2)
    recent_daily_mean = max(mean(recent_window), 0.1)
    current_cover_days = round(on_hand_units / recent_daily_mean, 1) if on_hand_units else 0.0

    coverage_units = on_hand_units + inbound_units
    projected_stockout_date = _projected_stockout_date(
        coverage_units=coverage_units,
        daily_demand=max(daily_forecast, 0.0),
        as_of_date=as_of_date or series[-1][0],
    )
    stockout_risk = _stockout_probability(
        demand_mean=demand_mean,
        demand_std=demand_std,
        coverage_units=coverage_units,
    )

    return ForecastSnapshot(
        sku=sku,
        chosen_model=chosen_model,
        protection_window_days=protection_window_days,
        demand_mean=demand_mean,
        demand_std=demand_std,
        current_cover_days=current_cover_days,
        projected_stockout_date_if_no_order=projected_stockout_date,
        stockout_risk=round(stockout_risk, 4),
    )


def _backtest_model(values: list[int], predictor: ModelPredictor) -> float:
    start_index = min(max(7, len(values) // 2), len(values) - 1)
    absolute_error = 0.0
    absolute_actual = 0.0

    for index in range(start_index, len(values)):
        history = values[:index]
        prediction = predictor(history)
        actual = values[index]
        absolute_error += abs(actual - prediction)
        absolute_actual += abs(actual)

    return absolute_error / max(absolute_actual, 1.0)


def _backtest_residual_std(values: list[int], predictor: ModelPredictor) -> float:
    start_index = min(max(7, len(values) // 2), len(values) - 1)
    residuals: list[float] = []

    for index in range(start_index, len(values)):
        history = values[:index]
        residuals.append(values[index] - predictor(history))

    return pstdev(residuals) if len(residuals) > 1 else 0.1


def _seasonal_naive(values: list[int]) -> float:
    if not values:
        return 0.0
    if len(values) >= 7:
        return float(values[-7])
    return _moving_average(values)


def _moving_average(values: list[int]) -> float:
    if not values:
        return 0.0
    window = values[-min(7, len(values)) :]
    return mean(window)


def _croston(values: list[int], alpha: float = 0.2) -> float:
    non_zero_indices = [index for index, value in enumerate(values) if value > 0]
    if not non_zero_indices:
        return 0.0

    demand_estimate = float(values[non_zero_indices[0]])
    interval_estimate = float(non_zero_indices[0] + 1)
    last_index = non_zero_indices[0]

    for index in non_zero_indices[1:]:
        demand = float(values[index])
        interval = float(index - last_index)
        demand_estimate = demand_estimate + alpha * (demand - demand_estimate)
        interval_estimate = interval_estimate + alpha * (interval - interval_estimate)
        last_index = index

    if interval_estimate <= 0:
        return 0.0

    return demand_estimate / interval_estimate


def _projected_stockout_date(
    *, coverage_units: int, daily_demand: float, as_of_date: date
) -> date | None:
    if coverage_units <= 0 or daily_demand <= 0:
        return None
    return as_of_date + timedelta(days=max(1, round(coverage_units / daily_demand)))


def _stockout_probability(
    *, demand_mean: float, demand_std: float, coverage_units: int
) -> float:
    if demand_mean <= 0:
        return 0.0
    if demand_std <= 0:
        return 1.0 if demand_mean > coverage_units else 0.0

    z_score = (coverage_units - demand_mean) / demand_std
    return 1 - _normal_cdf(z_score)


def _normal_cdf(value: float) -> float:
    return 0.5 * (1 + erf(value / sqrt(2)))


def _to_dense_daily_values(series: list[tuple[date, int]]) -> list[int]:
    if not series:
        return []

    daily_lookup = {sale_date: units for sale_date, units in series}
    start_date = series[0][0]
    end_date = series[-1][0]
    days = (end_date - start_date).days + 1

    return [
        daily_lookup.get(start_date + timedelta(days=offset), 0) for offset in range(days)
    ]
