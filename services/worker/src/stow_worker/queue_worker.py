from __future__ import annotations

import csv
from dataclasses import dataclass
from datetime import datetime
from io import StringIO
from pathlib import Path
from typing import Any, Callable, Protocol

from stow_worker.config import RunSettings
from stow_worker.job_runner import run_local_pipeline
from stow_worker.result_writer import mark_run_failed
from stow_worker.supabase_client import QueuedRun, QueuedUpload

RunPipeline = Callable[..., object]
PersistResult = Callable[..., None]

REQUIRED_COLUMNS_BY_KIND: dict[str, list[str]] = {
    "sales": ["sku", "date", "units_sold"],
    "inventory": ["sku", "on_hand"],
    "inbound": ["sku", "qty", "eta_date"],
    "item_master": ["sku", "supplier", "unit_cost"],
}

OPTIONAL_COLUMNS_BY_KIND: dict[str, list[str]] = {
    "item_master": [
        "case_pack",
        "moq",
        "lead_time_days",
        "selling_price",
        "gross_margin_per_unit",
        "max_stock_days",
        "shelf_life_days",
    ],
}


@dataclass(frozen=True)
class QueueIterationResult:
    run_id: str | None
    status: str


class QueueWorkerClient(Protocol):
    def claim_next_queued_run(self, *, worker_id: str, now: datetime) -> QueuedRun | None: ...

    def download_upload(self, storage_path: str) -> bytes: ...

    def update_run(self, run_id: str, values: dict[str, object]) -> None: ...


def process_next_run(
    *,
    client: QueueWorkerClient,
    worker_id: str,
    now: datetime,
    workdir: Path,
    run_pipeline: RunPipeline = run_local_pipeline,
    persist_result: PersistResult,
    ) -> QueueIterationResult:
    run = client.claim_next_queued_run(worker_id=worker_id, now=now)
    if not run:
        return QueueIterationResult(run_id=None, status="idle")

    try:
        materialized_paths = materialize_run_inputs(run=run, client=client, workdir=workdir)
        result = run_pipeline(
            sales_csv=materialized_paths["sales"],
            inventory_csv=materialized_paths["inventory"],
            inbound_csv=materialized_paths["inbound"],
            item_master_csv=materialized_paths["item_master"],
            settings=RunSettings(
                supplier_name=run.supplier_name,
                cash_budget=run.cash_budget,
                default_lead_time_days=run.default_lead_time_days,
                review_period_days=run.review_period_days,
                target_service_level=run.target_service_level,
                risk_mode=run.risk_mode,
            ),
        )
        persist_result(run, result, client=client, finished_at=now)
        return QueueIterationResult(run_id=run.id, status="completed")
    except Exception as exc:
        mark_run_failed(
            run_id=run.id,
            error_message=str(exc),
            client=client,
            finished_at=now,
        )
        return QueueIterationResult(run_id=run.id, status="failed")


def materialize_run_inputs(
    *,
    run: QueuedRun,
    client: QueueWorkerClient,
    workdir: Path,
) -> dict[str, Path]:
    uploads_by_kind = {upload.kind: upload for upload in run.uploads}
    missing_uploads = [
        kind for kind in REQUIRED_COLUMNS_BY_KIND if kind not in uploads_by_kind
    ]
    if missing_uploads:
        raise ValueError(f"Run {run.id} is missing uploads: {', '.join(missing_uploads)}")

    run_dir = workdir / run.id
    run_dir.mkdir(parents=True, exist_ok=True)
    materialized_paths: dict[str, Path] = {}

    for kind, upload in uploads_by_kind.items():
        raw_content = client.download_upload(upload.storage_path).decode("utf-8")
        normalized_content = normalize_upload_content(kind=kind, upload=upload, raw_content=raw_content)
        output_path = run_dir / f"{kind}.csv"
        output_path.write_text(normalized_content, encoding="utf-8")
        materialized_paths[kind] = output_path

    return materialized_paths


def normalize_upload_content(*, kind: str, upload: QueuedUpload, raw_content: str) -> str:
    lines = [line for line in raw_content.splitlines() if line.strip()]
    if not lines:
        if kind == "inbound":
            return "sku,qty,eta_date\n"
        raise ValueError(f"{upload.original_filename} is empty.")

    try:
        dialect = csv.Sniffer().sniff("\n".join(lines[:5]), delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    reader = csv.DictReader(StringIO(raw_content), dialect=dialect)
    source_headers = reader.fieldnames or []
    required_columns = REQUIRED_COLUMNS_BY_KIND[kind]
    resolved_required_headers = {
        column: _source_header_for_column(upload, column, source_headers)
        for column in required_columns
    }
    missing_source_headers = [
        upload.column_mapping.get(column, column)
        for column, source_header in resolved_required_headers.items()
        if source_header is None
    ]
    if missing_source_headers:
        raise ValueError(
            f"{upload.original_filename} references unmapped source headers: {', '.join(missing_source_headers)}"
        )
    optional_source_headers = {
        column: source_header
        for column in OPTIONAL_COLUMNS_BY_KIND.get(kind, [])
        if (source_header := _source_header_for_column(upload, column, source_headers)) is not None
    }
    resolved_source_headers = {
        **resolved_required_headers,
        **optional_source_headers,
    }
    _validate_resolved_source_headers(
        upload=upload,
        resolved_source_headers={
            column: source_header
            for column, source_header in resolved_source_headers.items()
            if source_header is not None
        },
        source_headers=source_headers,
    )

    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=[*required_columns, *optional_source_headers.keys()])
    writer.writeheader()

    for row in reader:
        normalized_row = {
            required_column: (row.get(source_header) or "").strip()
            for required_column in required_columns
            if (source_header := resolved_required_headers[required_column]) is not None
        }
        for optional_column, source_header in optional_source_headers.items():
            normalized_row[optional_column] = (row.get(source_header) or "").strip()
        writer.writerow(normalized_row)

    return output.getvalue()


def _validate_resolved_source_headers(
    *,
    upload: QueuedUpload,
    resolved_source_headers: dict[str, str],
    source_headers: list[str],
) -> None:
    columns_by_source_header: dict[str, list[str]] = {}
    for canonical_column, source_header in resolved_source_headers.items():
        header_key = source_header.strip()
        columns_by_source_header.setdefault(header_key, []).append(canonical_column)

    for source_header, canonical_columns in columns_by_source_header.items():
        if len(canonical_columns) > 1:
            raise ValueError(
                f"{upload.original_filename} maps source header {source_header!r} "
                "to multiple canonical fields: "
                f"{', '.join(canonical_columns)}."
            )

    source_header_counts: dict[str, int] = {}
    for source_header in source_headers:
        header_key = source_header.strip()
        source_header_counts[header_key] = source_header_counts.get(header_key, 0) + 1

    duplicate_mapped_headers = [
        source_header
        for source_header in columns_by_source_header
        if source_header_counts.get(source_header, 0) > 1
    ]
    if duplicate_mapped_headers:
        raise ValueError(
            f"{upload.original_filename} has mapped source header "
            f"{', '.join(duplicate_mapped_headers)} that appears more than once."
        )


def _source_header_for_column(
    upload: QueuedUpload,
    canonical_column: str,
    source_headers: list[str],
) -> str | None:
    mapped_header = upload.column_mapping.get(canonical_column)
    candidate_headers = [
        header
        for header in (mapped_header, canonical_column)
        if header
    ]
    normalized_source_headers = {
        source_header.strip(): source_header for source_header in source_headers
    }

    for candidate_header in candidate_headers:
        if candidate_header in source_headers:
            return candidate_header

        trimmed_candidate = candidate_header.strip()
        if trimmed_candidate in normalized_source_headers:
            return normalized_source_headers[trimmed_candidate]

    return None
