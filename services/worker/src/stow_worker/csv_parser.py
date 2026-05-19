import csv
import re
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path
from typing import Iterable

from stow_worker.config import DEFAULT_MARGIN_RATE, NEUTRAL_MARGIN_RATE, RunSettings


@dataclass(frozen=True)
class InboundShipment:
    eta_date: date
    qty: int


@dataclass(frozen=True)
class ItemRecord:
    sku: str
    supplier: str
    unit_cost: float
    case_pack: int
    moq: int
    lead_time_days: int
    gross_margin_per_unit: float
    selling_price: float | None = None
    max_stock_days: int | None = None
    shelf_life_days: int | None = None


@dataclass(frozen=True)
class ParsedSupplierDataset:
    sales_by_sku: dict[str, list[tuple[date, int]]]
    inventory_by_sku: dict[str, int]
    inbound_by_sku: dict[str, list[InboundShipment]]
    items_by_sku: dict[str, ItemRecord]
    as_of_date: date
    warnings: list[str] = field(default_factory=list)


def load_supplier_dataset(
    *,
    sales_csv: Path,
    inventory_csv: Path,
    inbound_csv: Path | None,
    item_master_csv: Path,
    settings: RunSettings,
) -> ParsedSupplierDataset:
    items_by_sku, warnings = _parse_item_master(item_master_csv, settings)
    sku_filter = set(items_by_sku.keys())
    sales_by_sku = _parse_sales(sales_csv, sku_filter)
    inventory_by_sku = _parse_inventory(inventory_csv, sku_filter)
    inbound_by_sku = _parse_inbound(inbound_csv, sku_filter) if inbound_csv else {}

    sales_dates = [sale_date for sku_sales in sales_by_sku.values() for sale_date, _ in sku_sales]
    as_of_date = max(sales_dates, default=date.today())

    return ParsedSupplierDataset(
        sales_by_sku=sales_by_sku,
        inventory_by_sku=inventory_by_sku,
        inbound_by_sku=inbound_by_sku,
        items_by_sku=items_by_sku,
        as_of_date=as_of_date,
        warnings=warnings,
    )


def _parse_sales(path: Path, sku_filter: set[str]) -> dict[str, list[tuple[date, int]]]:
    grouped_sales: dict[str, dict[date, int]] = defaultdict(lambda: defaultdict(int))

    for row in _read_rows(path, required_fields=("sku", "date", "units_sold")):
        sku = row["sku"].strip()
        if sku not in sku_filter:
            continue

        sale_date = date.fromisoformat(row["date"].strip())
        units_sold = int(row["units_sold"])
        grouped_sales[sku][sale_date] += units_sold

    return {
        sku: sorted(day_sales.items(), key=lambda item: item[0])
        for sku, day_sales in grouped_sales.items()
    }


def _parse_inventory(path: Path, sku_filter: set[str]) -> dict[str, int]:
    inventory_by_sku: dict[str, int] = {}

    for row in _read_rows(path, required_fields=("sku", "on_hand")):
        sku = row["sku"].strip()
        if sku not in sku_filter:
            continue
        inventory_by_sku[sku] = int(row["on_hand"])

    return inventory_by_sku


def _parse_inbound(path: Path, sku_filter: set[str]) -> dict[str, list[InboundShipment]]:
    inbound_by_sku: dict[str, list[InboundShipment]] = defaultdict(list)

    for row in _read_rows(
        path,
        required_fields=("sku", "qty", "eta_date"),
        allow_empty=True,
    ):
        sku = row["sku"].strip()
        if sku not in sku_filter:
            continue

        inbound_by_sku[sku].append(
            InboundShipment(
                qty=int(row["qty"]),
                eta_date=date.fromisoformat(row["eta_date"].strip()),
            )
        )

    for shipments in inbound_by_sku.values():
        shipments.sort(key=lambda shipment: shipment.eta_date)

    return dict(inbound_by_sku)


def _parse_item_master(
    path: Path, settings: RunSettings
) -> tuple[dict[str, ItemRecord], list[str]]:
    items_by_sku: dict[str, ItemRecord] = {}
    warnings: list[str] = []
    available_suppliers: set[str] = set()
    supplier_filter = _supplier_key(settings.supplier_name)
    fuzzy_supplier_matches: dict[str, str] = {}
    warned_supplier_matches: set[str] = set()
    rows = _read_rows(path, required_fields=("sku", "supplier", "unit_cost"))

    available_supplier_names = [
        _normalize_display_text(row["supplier"])
        for row in rows
        if _normalize_display_text(row["supplier"])
    ]
    for supplier_name in sorted(set(available_supplier_names)):
        if _supplier_key(supplier_name) == supplier_filter:
            fuzzy_supplier_matches[supplier_name] = "exact"

    if not fuzzy_supplier_matches:
        resolved_fuzzy_supplier = _resolve_unique_fuzzy_supplier(
            settings.supplier_name,
            sorted(set(available_supplier_names)),
        )
        if resolved_fuzzy_supplier:
            fuzzy_supplier_matches[resolved_fuzzy_supplier] = "fuzzy"

    for row in rows:
        supplier = _normalize_display_text(row["supplier"])
        if supplier:
            available_suppliers.add(supplier)
        supplier_match_type = fuzzy_supplier_matches.get(supplier)
        if not supplier_match_type:
            continue
        if supplier_match_type == "fuzzy" and supplier not in warned_supplier_matches:
            warnings.append(
                f"matched supplier {supplier!r} for requested supplier "
                f"{settings.supplier_name!r} after normalizing punctuation and spelling."
            )
            warned_supplier_matches.add(supplier)

        sku = row["sku"].strip()
        unit_cost = _parse_float(row, "unit_cost")
        selling_price = _parse_optional_float(row, "selling_price")
        explicit_margin = _parse_optional_float(row, "gross_margin_per_unit")
        lead_time_days = _parse_defaulted_int(
            row,
            "lead_time_days",
            default=settings.default_lead_time_days,
            sku=sku,
            warnings=warnings,
            min_value=1,
        )
        case_pack = _parse_defaulted_int(
            row,
            "case_pack",
            default=1,
            sku=sku,
            warnings=warnings,
            min_value=1,
        )
        moq = _parse_defaulted_int(
            row,
            "moq",
            default=0,
            sku=sku,
            warnings=warnings,
            min_value=0,
        )

        if explicit_margin is not None:
            gross_margin_per_unit = explicit_margin
        elif selling_price is not None:
            gross_margin_per_unit = round(selling_price * DEFAULT_MARGIN_RATE, 2)
            warnings.append(
                f"{sku}: gross_margin_per_unit missing, derived {gross_margin_per_unit} "
                f"from selling_price using default margin rate."
            )
        else:
            gross_margin_per_unit = round(max(unit_cost * NEUTRAL_MARGIN_RATE, 1.0), 2)
            warnings.append(
                f"{sku}: using neutral gross margin fallback because selling price "
                "and explicit margin were missing."
            )

        items_by_sku[sku] = ItemRecord(
            sku=sku,
            supplier=supplier,
            unit_cost=unit_cost,
            case_pack=case_pack,
            moq=moq,
            lead_time_days=lead_time_days,
            selling_price=selling_price,
            gross_margin_per_unit=gross_margin_per_unit,
            max_stock_days=_parse_optional_int(row, "max_stock_days"),
            shelf_life_days=_parse_optional_int(row, "shelf_life_days"),
        )

    if not items_by_sku:
        available = ", ".join(sorted(available_suppliers)) or "none"
        raise ValueError(
            f"No item_master rows found for supplier {settings.supplier_name}. "
            f"Available suppliers: {available}. Check supplier spelling, casing, and spacing."
        )

    return items_by_sku, warnings


def _parse_float(row: dict[str, str], field_name: str) -> float:
    return float(_field_value(row, field_name))


def _parse_optional_float(row: dict[str, str], field_name: str) -> float | None:
    raw = _field_value(row, field_name)
    return float(raw) if raw else None


def _parse_optional_int(row: dict[str, str], field_name: str) -> int | None:
    raw = _field_value(row, field_name)
    return int(raw) if raw else None


def _parse_defaulted_int(
    row: dict[str, str],
    field_name: str,
    *,
    default: int,
    sku: str,
    warnings: list[str],
    min_value: int | None = None,
) -> int:
    raw = _field_value(row, field_name)
    if raw:
        value = int(raw)
    else:
        value = default
        warnings.append(f"{sku}: {field_name} missing or blank, defaulted to {default}.")

    if min_value is not None:
        if value < min_value:
            warnings.append(
                f"{sku}: {field_name} {value} is below minimum {min_value}, "
                f"clamped to {min_value}."
            )
            value = min_value
    return value


def _field_value(row: dict[str, str], field_name: str) -> str:
    raw = row.get(field_name, "")
    return raw.strip() if raw is not None else ""


def _normalize_display_text(value: str) -> str:
    return " ".join(value.strip().split())


def _supplier_key(value: str) -> str:
    legal_suffixes = {
        "ab",
        "bv",
        "co",
        "company",
        "corp",
        "corporation",
        "gmbh",
        "inc",
        "limited",
        "llc",
        "ltd",
        "oy",
        "plc",
        "sa",
    }
    tokens = re.sub(r"[^a-z0-9]+", " ", value.casefold()).split()
    meaningful_tokens = [token for token in tokens if token not in legal_suffixes]
    return " ".join(meaningful_tokens)


def _resolve_unique_fuzzy_supplier(
    requested_supplier: str,
    available_suppliers: list[str],
) -> str | None:
    requested_key = _supplier_key(requested_supplier)
    scored_suppliers = sorted(
        (
            (
                max(
                    SequenceMatcher(None, requested_key, _supplier_key(supplier)).ratio(),
                    _supplier_token_overlap(requested_key, _supplier_key(supplier)),
                ),
                supplier,
            )
            for supplier in available_suppliers
            if _supplier_key(supplier)
            and _leading_token_similarity(requested_key, _supplier_key(supplier)) >= 0.8
        ),
        reverse=True,
    )
    if not scored_suppliers:
        return None

    best_score, best_supplier = scored_suppliers[0]
    second_best_score = scored_suppliers[1][0] if len(scored_suppliers) > 1 else 0.0
    if best_score >= 0.88 and best_score - second_best_score >= 0.08:
        return best_supplier

    return None


def _supplier_token_overlap(left: str, right: str) -> float:
    left_tokens = set(left.split())
    right_tokens = set(right.split())
    if not left_tokens or not right_tokens:
        return 0.0
    return len(left_tokens & right_tokens) / len(left_tokens | right_tokens)


def _leading_token_similarity(left: str, right: str) -> float:
    left_token = left.split(maxsplit=1)[0] if left else ""
    right_token = right.split(maxsplit=1)[0] if right else ""
    if not left_token or not right_token:
        return 0.0
    return SequenceMatcher(None, left_token, right_token).ratio()


def _read_rows(
    path: Path,
    *,
    required_fields: tuple[str, ...],
    allow_empty: bool = False,
) -> Iterable[dict[str, str]]:
    sample = path.read_text(encoding="utf-8").splitlines()
    if not sample:
        if allow_empty:
            return []
        raise _required_header_error(path, required_fields)

    preview = "\n".join(sample[:5])
    try:
        dialect = csv.Sniffer().sniff(preview, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel

    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle, dialect=dialect)
        fieldnames = tuple(reader.fieldnames or ())
        missing_fields = [field for field in required_fields if field not in fieldnames]
        if missing_fields:
            raise ValueError(
                f"{path.name} is missing required columns: {', '.join(missing_fields)}. "
                f"The file must include a header row with: {', '.join(required_fields)}."
            )
        return list(reader)


def _required_header_error(path: Path, required_fields: tuple[str, ...]) -> ValueError:
    return ValueError(
        f"{path.name} must include a header row with required columns: "
        f"{', '.join(required_fields)}."
    )
