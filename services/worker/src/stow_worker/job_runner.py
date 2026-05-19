from dataclasses import dataclass
from pathlib import Path

from stow_worker.config import RunSettings
from stow_worker.csv_parser import ParsedSupplierDataset, load_supplier_dataset
from stow_worker.forecasting import ForecastSnapshot, select_forecast_model
from stow_worker.optimizer import OptimizerInput, Recommendation, optimize_recommendations


@dataclass(frozen=True)
class PipelineResult:
    dataset: ParsedSupplierDataset
    forecasts: list[ForecastSnapshot]
    recommendations: list[Recommendation]
    summary: dict[str, float | int | str]
    warnings: list[str]


def run_local_pipeline(
    *,
    sales_csv: Path,
    inventory_csv: Path,
    inbound_csv: Path | None,
    item_master_csv: Path,
    settings: RunSettings,
) -> PipelineResult:
    dataset = load_supplier_dataset(
        sales_csv=sales_csv,
        inventory_csv=inventory_csv,
        inbound_csv=inbound_csv,
        item_master_csv=item_master_csv,
        settings=settings,
    )

    forecasts, optimizer_inputs = _build_optimizer_inputs(dataset, settings)
    recommendations = optimize_recommendations(optimizer_inputs, settings)
    total_spend = round(sum(recommendation.spend for recommendation in recommendations), 2)
    stockouts_avoided = sum(1 for recommendation in recommendations if recommendation.recommended_qty > 0)
    projected_margin = round(
        sum(recommendation.expected_margin_protected for recommendation in recommendations), 2
    )

    return PipelineResult(
        dataset=dataset,
        forecasts=forecasts,
        recommendations=recommendations,
        summary={
            "binding_constraint": _top_binding_constraint(recommendations, settings.cash_budget),
            "projected_margin_protected": projected_margin,
            "sku_count": len(recommendations),
            "stockouts_avoided": stockouts_avoided,
            "total_spend_used": total_spend,
        },
        warnings=dataset.warnings,
    )


def _build_optimizer_inputs(
    dataset: ParsedSupplierDataset, settings: RunSettings
) -> tuple[list[ForecastSnapshot], list[OptimizerInput]]:
    forecasts: list[ForecastSnapshot] = []
    optimizer_inputs: list[OptimizerInput] = []

    for sku, item in dataset.items_by_sku.items():
        on_hand = dataset.inventory_by_sku.get(sku, 0)
        protection_window = settings.review_period_days + item.lead_time_days
        inbound_before_horizon = sum(
            shipment.qty
            for shipment in dataset.inbound_by_sku.get(sku, [])
            if shipment.eta_date <= dataset.as_of_date.fromordinal(
                dataset.as_of_date.toordinal() + protection_window
            )
        )
        forecast = select_forecast_model(
            dataset.sales_by_sku.get(sku, []),
            protection_window_days=protection_window,
            sku=sku,
            on_hand_units=on_hand,
            inbound_units=inbound_before_horizon,
            as_of_date=dataset.as_of_date,
        )
        forecasts.append(forecast)
        optimizer_inputs.append(
            OptimizerInput(
                sku=sku,
                supplier=item.supplier,
                unit_cost=item.unit_cost,
                case_pack=item.case_pack,
                moq=item.moq,
                available_units=on_hand + inbound_before_horizon,
                gross_margin_per_unit=item.gross_margin_per_unit,
                lead_time_days=item.lead_time_days,
                max_stock_days=item.max_stock_days,
                forecast=forecast,
            )
        )

    return forecasts, optimizer_inputs


def _top_binding_constraint(
    recommendations: list[Recommendation], cash_budget: float
) -> str:
    total_spend = sum(recommendation.spend for recommendation in recommendations)
    if total_spend >= cash_budget * 0.9:
        return "Cash budget"
    if any("MOQ and case pack" in recommendation.binding_reason for recommendation in recommendations):
        return "MOQ and case pack"
    return "Protection window demand"
