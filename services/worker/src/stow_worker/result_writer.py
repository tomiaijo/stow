from __future__ import annotations

from datetime import datetime
from typing import Protocol

from stow_worker.job_runner import PipelineResult


class ResultWriterClient(Protocol):
    def replace_rows(self, *, table: str, run_id: str, rows: list[dict[str, object]]) -> None: ...

    def update_run(self, run_id: str, values: dict[str, object]) -> None: ...


def persist_pipeline_result(
    *,
    run_id: str,
    pipeline_result: PipelineResult,
    client: ResultWriterClient,
    finished_at: datetime,
) -> None:
    dataset = pipeline_result.dataset

    client.replace_rows(
        table="normalized_sales",
        run_id=run_id,
        rows=[
            {
                "run_id": run_id,
                "sku": sku,
                "date": sale_date.isoformat(),
                "units_sold": units_sold,
            }
            for sku, sales in dataset.sales_by_sku.items()
            for sale_date, units_sold in sales
        ],
    )
    client.replace_rows(
        table="normalized_inventory",
        run_id=run_id,
        rows=[
            {
                "run_id": run_id,
                "sku": sku,
                "on_hand": on_hand,
            }
            for sku, on_hand in dataset.inventory_by_sku.items()
        ],
    )
    client.replace_rows(
        table="normalized_inbound",
        run_id=run_id,
        rows=[
            {
                "run_id": run_id,
                "sku": sku,
                "eta_date": shipment.eta_date.isoformat(),
                "qty": shipment.qty,
            }
            for sku, shipments in dataset.inbound_by_sku.items()
            for shipment in shipments
        ],
    )
    client.replace_rows(
        table="normalized_items",
        run_id=run_id,
        rows=[
            {
                "run_id": run_id,
                "sku": item.sku,
                "supplier": item.supplier,
                "unit_cost": item.unit_cost,
                "case_pack": item.case_pack,
                "moq": item.moq,
                "lead_time_days": item.lead_time_days,
                "selling_price": item.selling_price,
                "gross_margin_per_unit": item.gross_margin_per_unit,
                "max_stock_days": item.max_stock_days,
                "shelf_life_days": item.shelf_life_days,
            }
            for item in dataset.items_by_sku.values()
        ],
    )
    client.replace_rows(
        table="forecast_outputs",
        run_id=run_id,
        rows=[
            {
                "run_id": run_id,
                "sku": forecast.sku,
                "chosen_model": forecast.chosen_model,
                "protection_window_days": forecast.protection_window_days,
                "demand_mean": forecast.demand_mean,
                "demand_std": forecast.demand_std,
                "current_cover_days": forecast.current_cover_days,
                "projected_stockout_date_if_no_order": (
                    forecast.projected_stockout_date_if_no_order.isoformat()
                    if forecast.projected_stockout_date_if_no_order
                    else None
                ),
                "stockout_risk": forecast.stockout_risk,
            }
            for forecast in pipeline_result.forecasts
        ],
    )
    client.replace_rows(
        table="recommendations",
        run_id=run_id,
        rows=[
            {
                "run_id": run_id,
                "sku": recommendation.sku,
                "recommended_qty": recommendation.recommended_qty,
                "spend": recommendation.spend,
                "projected_cover_days_after_order": recommendation.projected_cover_days_after_order,
                "expected_margin_protected": recommendation.expected_margin_protected,
                "holding_penalty": recommendation.holding_penalty,
                "objective_value": recommendation.objective_value,
                "binding_reason": recommendation.binding_reason,
                "explanation": recommendation.explanation,
            }
            for recommendation in pipeline_result.recommendations
        ],
    )
    client.update_run(
        run_id,
        {
            "error_message": None,
            "finished_at": finished_at.isoformat(),
            "locked_at": None,
            "locked_by": None,
            "status": "completed",
        },
    )


def mark_run_failed(
    *,
    run_id: str,
    error_message: str,
    client: ResultWriterClient,
    finished_at: datetime,
) -> None:
    client.update_run(
        run_id,
        {
            "error_message": error_message,
            "finished_at": finished_at.isoformat(),
            "locked_at": None,
            "locked_by": None,
            "status": "failed",
        },
    )
