from pathlib import Path

from stow_worker.config import RunSettings
from stow_worker.job_runner import run_local_pipeline


def test_sample_dataset_produces_non_empty_recommendations() -> None:
    root = Path(__file__).resolve().parents[3]
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=180.0,
        review_period_days=14,
        target_service_level=0.95,
        risk_mode="aggressive",
    )

    result = run_local_pipeline(
        sales_csv=root / "examples" / "sales.csv",
        inventory_csv=root / "examples" / "inventory.csv",
        inbound_csv=root / "examples" / "inbound.csv",
        item_master_csv=root / "examples" / "item_master.csv",
        settings=settings,
    )

    assert result.recommendations
    assert any(recommendation.recommended_qty > 0 for recommendation in result.recommendations)
    assert result.summary["sku_count"] >= 1
    assert result.recommendations[0].reason


def test_local_pipeline_accepts_no_inbound_file() -> None:
    root = Path(__file__).resolve().parents[3]
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=180.0,
        review_period_days=14,
        target_service_level=0.95,
        risk_mode="aggressive",
    )

    result = run_local_pipeline(
        sales_csv=root / "examples" / "sales.csv",
        inventory_csv=root / "examples" / "inventory.csv",
        inbound_csv=None,
        item_master_csv=root / "examples" / "item_master.csv",
        settings=settings,
    )

    assert result.dataset.inbound_by_sku == {}
    assert result.recommendations
