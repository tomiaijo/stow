from __future__ import annotations

from pathlib import Path

import pytest

from stow_worker.config import RunSettings
from stow_worker.csv_parser import load_supplier_dataset


def test_supplier_filter_matches_case_and_whitespace_differences(tmp_path: Path) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,supplier,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
            "SKU-1, North   Dock Supply ,10.00,6,12,9,4.00\n"
        ),
    )

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(supplier_name="north dock supply", cash_budget=100.0),
    )

    assert set(dataset.items_by_sku) == {"SKU-1"}
    assert dataset.items_by_sku["SKU-1"].supplier == "North Dock Supply"


def test_supplier_filter_matches_punctuation_suffix_and_unique_typo(tmp_path: Path) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,supplier,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
            "SKU-1,North-Dock Supply LLC,10.00,6,12,9,4.00\n"
            "SKU-2,Harbor Side Outlet,8.00,6,12,9,3.00\n"
        ),
    )

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(supplier_name="North Dock Suply", cash_budget=100.0),
    )

    assert set(dataset.items_by_sku) == {"SKU-1"}
    assert any("matched supplier" in warning for warning in dataset.warnings)


def test_item_master_defaults_blank_lead_time_case_pack_and_moq_with_warnings(
    tmp_path: Path,
) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,supplier,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
            "SKU-1,North Dock Supply,10.00,,,,4.00\n"
        ),
    )

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(
            supplier_name="North Dock Supply",
            cash_budget=100.0,
            default_lead_time_days=21,
        ),
    )

    item = dataset.items_by_sku["SKU-1"]
    assert item.lead_time_days == 21
    assert item.case_pack == 1
    assert item.moq == 0
    assert any("SKU-1" in warning and "lead_time_days" in warning for warning in dataset.warnings)
    assert any("SKU-1" in warning and "case_pack" in warning for warning in dataset.warnings)
    assert any("SKU-1" in warning and "moq" in warning for warning in dataset.warnings)


def test_item_master_defaults_missing_lead_time_case_pack_and_moq_with_warnings(
    tmp_path: Path,
) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,supplier,unit_cost,gross_margin_per_unit\n"
            "SKU-1,North Dock Supply,10.00,4.00\n"
        ),
    )

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
    )

    item = dataset.items_by_sku["SKU-1"]
    assert item.lead_time_days == 14
    assert item.case_pack == 1
    assert item.moq == 0
    assert any("SKU-1" in warning and "lead_time_days" in warning for warning in dataset.warnings)
    assert any("SKU-1" in warning and "case_pack" in warning for warning in dataset.warnings)
    assert any("SKU-1" in warning and "moq" in warning for warning in dataset.warnings)


def test_inbound_header_only_file_parses_as_no_inbound(tmp_path: Path) -> None:
    paths = _write_dataset(tmp_path, inbound="sku,qty,eta_date\n")

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
    )

    assert dataset.inbound_by_sku == {}


def test_blank_inbound_file_parses_as_no_inbound(tmp_path: Path) -> None:
    paths = _write_dataset(tmp_path, inbound="")

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
    )

    assert dataset.inbound_by_sku == {}


def test_blank_sales_file_fails_with_required_header_message(tmp_path: Path) -> None:
    paths = _write_dataset(tmp_path, sales="")

    with pytest.raises(ValueError, match="sales.csv.*header.*sku.*date.*units_sold"):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def test_headerless_sales_file_fails_with_required_header_message(tmp_path: Path) -> None:
    paths = _write_dataset(tmp_path, sales="SKU-1,2026-04-01,3\n")

    with pytest.raises(ValueError, match="sales.csv.*header.*sku.*date.*units_sold"):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def test_single_column_sales_file_fails_with_missing_required_columns_message(
    tmp_path: Path,
) -> None:
    paths = _write_dataset(tmp_path, sales="sku\nSKU-1\n")

    with pytest.raises(ValueError, match="sales.csv.*missing required columns.*date.*units_sold"):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def test_blank_inventory_file_fails_with_required_header_message(tmp_path: Path) -> None:
    paths = _write_dataset(tmp_path, inventory="")

    with pytest.raises(ValueError, match="inventory.csv.*header.*sku.*on_hand"):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def test_single_column_item_master_file_fails_with_missing_required_columns_message(
    tmp_path: Path,
) -> None:
    paths = _write_dataset(tmp_path, item_master="sku\nSKU-1\n")

    with pytest.raises(
        ValueError,
        match="item_master.csv.*missing required columns.*supplier.*unit_cost",
    ):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def test_item_master_missing_required_field_fails_clearly(tmp_path: Path) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
            "SKU-1,10.00,6,12,9,4.00\n"
        ),
    )

    with pytest.raises(ValueError, match="item_master.csv.*missing required columns.*supplier"):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def test_case_pack_moq_and_lead_time_clamps_emit_warnings(tmp_path: Path) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,supplier,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
            "SKU-1,North Dock Supply,10.00,0,-5,-2,4.00\n"
        ),
    )

    dataset = load_supplier_dataset(
        **paths,
        settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
    )

    item = dataset.items_by_sku["SKU-1"]
    assert item.case_pack == 1
    assert item.moq == 0
    assert item.lead_time_days == 1
    assert any("SKU-1" in warning and "case_pack" in warning and "1" in warning for warning in dataset.warnings)
    assert any("SKU-1" in warning and "moq" in warning and "0" in warning for warning in dataset.warnings)
    assert any("SKU-1" in warning and "lead_time_days" in warning and "1" in warning for warning in dataset.warnings)


def test_supplier_mismatch_error_names_available_suppliers(tmp_path: Path) -> None:
    paths = _write_dataset(
        tmp_path,
        item_master=(
            "sku,supplier,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
            "SKU-1,South Dock Supply,10.00,6,12,9,4.00\n"
        ),
    )

    with pytest.raises(ValueError, match="South Dock Supply"):
        load_supplier_dataset(
            **paths,
            settings=RunSettings(supplier_name="North Dock Supply", cash_budget=100.0),
        )


def _write_dataset(
    tmp_path: Path,
    *,
    sales: str = "sku,date,units_sold\nSKU-1,2026-04-01,3\n",
    inventory: str = "sku,on_hand\nSKU-1,7\n",
    item_master: str = (
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days,gross_margin_per_unit\n"
        "SKU-1,North Dock Supply,10.00,6,12,9,4.00\n"
    ),
    inbound: str = "sku,qty,eta_date\nSKU-1,5,2026-04-20\n",
) -> dict[str, Path]:
    sales_csv = tmp_path / "sales.csv"
    inventory_csv = tmp_path / "inventory.csv"
    inbound_csv = tmp_path / "inbound.csv"
    item_master_csv = tmp_path / "item_master.csv"

    sales_csv.write_text(sales, encoding="utf-8")
    inventory_csv.write_text(inventory, encoding="utf-8")
    inbound_csv.write_text(inbound, encoding="utf-8")
    item_master_csv.write_text(item_master, encoding="utf-8")

    return {
        "sales_csv": sales_csv,
        "inventory_csv": inventory_csv,
        "inbound_csv": inbound_csv,
        "item_master_csv": item_master_csv,
    }
