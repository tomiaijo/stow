from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from stow_worker.config import RunSettings
from stow_worker.job_runner import run_local_pipeline
from stow_worker.result_writer import mark_run_failed, persist_pipeline_result


def test_persist_pipeline_result_replaces_output_tables_and_marks_run_completed() -> None:
    root = Path(__file__).resolve().parents[3]
    result = run_local_pipeline(
        sales_csv=root / "examples" / "sales.csv",
        inventory_csv=root / "examples" / "inventory.csv",
        inbound_csv=root / "examples" / "inbound.csv",
        item_master_csv=root / "examples" / "item_master.csv",
        settings=RunSettings(
            supplier_name="North Dock Supply",
            cash_budget=180.0,
            review_period_days=14,
            target_service_level=0.95,
            risk_mode="aggressive",
        ),
    )
    client = FakeResultWriterClient()
    finished_at = datetime(2026, 4, 10, 9, 15, tzinfo=timezone.utc)

    persist_pipeline_result(
        run_id="44444444-4444-4444-4444-444444444444",
        pipeline_result=result,
        client=client,
        finished_at=finished_at,
    )

    assert set(client.replaced_rows) == {
        "forecast_outputs",
        "normalized_inbound",
        "normalized_inventory",
        "normalized_items",
        "normalized_sales",
        "recommendations",
    }
    assert client.replaced_rows["normalized_sales"][0]["run_id"] == "44444444-4444-4444-4444-444444444444"
    assert {"sku", "recommended_qty", "spend", "binding_reason"} <= set(
        client.replaced_rows["recommendations"][0]
    )
    assert {"sku", "chosen_model", "current_cover_days", "stockout_risk"} <= set(
        client.replaced_rows["forecast_outputs"][0]
    )
    assert client.updated_runs == [
        (
            "44444444-4444-4444-4444-444444444444",
            {
                "error_message": None,
                "finished_at": "2026-04-10T09:15:00+00:00",
                "locked_at": None,
                "locked_by": None,
                "status": "completed",
            },
        )
    ]


def test_mark_run_failed_persists_error_message() -> None:
    client = FakeResultWriterClient()

    mark_run_failed(
        run_id="44444444-4444-4444-4444-444444444444",
        error_message="worker exploded",
        client=client,
        finished_at=datetime(2026, 4, 10, 9, 15, tzinfo=timezone.utc),
    )

    assert client.updated_runs == [
        (
            "44444444-4444-4444-4444-444444444444",
            {
                "error_message": "worker exploded",
                "finished_at": "2026-04-10T09:15:00+00:00",
                "locked_at": None,
                "locked_by": None,
                "status": "failed",
            },
        )
    ]


class FakeResultWriterClient:
    def __init__(self) -> None:
        self.replaced_rows: dict[str, list[dict[str, object]]] = {}
        self.updated_runs: list[tuple[str, dict[str, object]]] = []

    def replace_rows(self, *, table: str, run_id: str, rows: list[dict[str, object]]) -> None:
        self.replaced_rows[table] = rows

    def update_run(self, run_id: str, values: dict[str, object]) -> None:
        self.updated_runs.append((run_id, values))
