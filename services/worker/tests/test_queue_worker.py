from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

import pytest

from stow_worker.queue_worker import normalize_upload_content, process_next_run
from stow_worker.supabase_client import QueuedRun, QueuedUpload


def test_process_next_run_claims_downloads_and_materializes_canonical_csvs() -> None:
    queued_run = build_queued_run()
    client = FakeQueueClient(
        queued_run=queued_run,
        uploads_by_path={
            queued_run.uploads[0].storage_path: b"sku_code,sold on,units\nROPE-01,2026-04-01,4\n",
            queued_run.uploads[1].storage_path: b"sku,on_hand\nROPE-01,12\n",
            queued_run.uploads[2].storage_path: b"sku,qty,eta_date\nROPE-01,6,2026-04-10\n",
            queued_run.uploads[3].storage_path: (
                b"sku,vendor,unit_cost,case_pack,moq,lead_time_days\n"
                b"ROPE-01,North Dock Supply,5,6,12,10\n"
            ),
        },
    )
    pipeline_calls: list[dict[str, Any]] = []
    persisted_results: list[tuple[QueuedRun, object, datetime]] = []
    now = datetime(2026, 4, 10, 9, 0, tzinfo=timezone.utc)

    with TemporaryDirectory() as temp_dir:
        outcome = process_next_run(
            client=client,
            worker_id="worker-1",
            now=now,
            workdir=Path(temp_dir),
            run_pipeline=record_pipeline_call(pipeline_calls),
            persist_result=lambda run, result, *, client, finished_at: persisted_results.append(
                (run, result, finished_at)
            ),
        )

    assert outcome.status == "completed"
    assert outcome.run_id == queued_run.id
    assert client.downloaded_paths == [upload.storage_path for upload in queued_run.uploads]
    assert pipeline_calls
    assert pipeline_calls[0]["sales_header"] == "sku,date,units_sold"
    assert pipeline_calls[0]["item_master_header"] == "sku,supplier,unit_cost,case_pack,moq,lead_time_days"
    assert pipeline_calls[0]["supplier_name"] == "North Dock Supply"
    assert pipeline_calls[0]["default_lead_time_days"] == 21
    assert persisted_results == [(queued_run, {"summary": "ok"}, now)]


def test_process_next_run_marks_the_run_failed_when_pipeline_raises() -> None:
    queued_run = build_queued_run()
    client = FakeQueueClient(
        queued_run=queued_run,
        uploads_by_path={
            queued_run.uploads[0].storage_path: b"sku_code,sold on,units\nROPE-01,2026-04-01,4\n",
            queued_run.uploads[1].storage_path: b"sku,on_hand\nROPE-01,12\n",
            queued_run.uploads[2].storage_path: b"sku,qty,eta_date\nROPE-01,6,2026-04-10\n",
            queued_run.uploads[3].storage_path: (
                b"sku,vendor,unit_cost,case_pack,moq,lead_time_days\n"
                b"ROPE-01,North Dock Supply,5,6,12,10\n"
            ),
        },
    )
    now = datetime(2026, 4, 10, 9, 0, tzinfo=timezone.utc)

    with TemporaryDirectory() as temp_dir:
        outcome = process_next_run(
            client=client,
            worker_id="worker-1",
            now=now,
            workdir=Path(temp_dir),
            run_pipeline=lambda **_: (_ for _ in ()).throw(ValueError("broken upload")),
            persist_result=lambda **_: None,
        )

    assert outcome.status == "failed"
    assert outcome.run_id == queued_run.id
    assert client.updated_runs == [
        (
            queued_run.id,
            {
                "error_message": "broken upload",
                "finished_at": "2026-04-10T09:00:00+00:00",
                "locked_at": None,
                "locked_by": None,
                "status": "failed",
            },
        )
    ]


def test_process_next_run_materializes_item_master_without_defaultable_mappings() -> None:
    queued_run = build_queued_run(
        item_master_mapping={
            "sku": "sku",
            "supplier": "vendor",
            "unit_cost": "unit_cost",
        },
    )
    client = FakeQueueClient(
        queued_run=queued_run,
        uploads_by_path={
            queued_run.uploads[0].storage_path: b"sku_code,sold on,units\nROPE-01,2026-04-01,4\n",
            queued_run.uploads[1].storage_path: b"sku,on_hand\nROPE-01,12\n",
            queued_run.uploads[2].storage_path: b"sku,qty,eta_date\nROPE-01,6,2026-04-10\n",
            queued_run.uploads[3].storage_path: b"sku,vendor,unit_cost\nROPE-01,North Dock Supply,5\n",
        },
    )
    pipeline_calls: list[dict[str, Any]] = []
    now = datetime(2026, 4, 10, 9, 0, tzinfo=timezone.utc)

    with TemporaryDirectory() as temp_dir:
        outcome = process_next_run(
            client=client,
            worker_id="worker-1",
            now=now,
            workdir=Path(temp_dir),
            run_pipeline=record_pipeline_call(pipeline_calls),
            persist_result=lambda run, result, *, client, finished_at: None,
        )

    assert outcome.status == "completed"
    assert pipeline_calls[0]["item_master_header"] == "sku,supplier,unit_cost"


def test_process_next_run_materializes_blank_inbound_as_empty_canonical_csv() -> None:
    queued_run = build_queued_run()
    client = FakeQueueClient(
        queued_run=queued_run,
        uploads_by_path={
            queued_run.uploads[0].storage_path: b"sku_code,sold on,units\nROPE-01,2026-04-01,4\n",
            queued_run.uploads[1].storage_path: b"sku,on_hand\nROPE-01,12\n",
            queued_run.uploads[2].storage_path: b"",
            queued_run.uploads[3].storage_path: (
                b"sku,vendor,unit_cost,case_pack,moq,lead_time_days\n"
                b"ROPE-01,North Dock Supply,5,6,12,10\n"
            ),
        },
    )
    pipeline_calls: list[dict[str, Any]] = []
    now = datetime(2026, 4, 10, 9, 0, tzinfo=timezone.utc)

    with TemporaryDirectory() as temp_dir:
        outcome = process_next_run(
            client=client,
            worker_id="worker-1",
            now=now,
            workdir=Path(temp_dir),
            run_pipeline=record_pipeline_call(pipeline_calls),
            persist_result=lambda run, result, *, client, finished_at: None,
        )

    assert outcome.status == "completed"
    assert pipeline_calls[0]["inbound_content"] == "sku,qty,eta_date\n"


def test_process_next_run_accepts_canonicalized_uploads_with_original_mappings() -> None:
    queued_run = build_queued_run()
    client = FakeQueueClient(
        queued_run=queued_run,
        uploads_by_path={
            queued_run.uploads[0].storage_path: b"sku,date,units_sold\nROPE-01,2026-04-01,4\n",
            queued_run.uploads[1].storage_path: b"sku,on_hand\nROPE-01,12\n",
            queued_run.uploads[2].storage_path: b"sku,qty,eta_date\nROPE-01,6,2026-04-10\n",
            queued_run.uploads[3].storage_path: (
                b"sku,supplier,unit_cost,case_pack,moq,lead_time_days\n"
                b"ROPE-01,North Dock Supply,5,6,12,10\n"
            ),
        },
    )
    pipeline_calls: list[dict[str, Any]] = []
    now = datetime(2026, 4, 10, 9, 0, tzinfo=timezone.utc)

    with TemporaryDirectory() as temp_dir:
        outcome = process_next_run(
            client=client,
            worker_id="worker-1",
            now=now,
            workdir=Path(temp_dir),
            run_pipeline=record_pipeline_call(pipeline_calls),
            persist_result=lambda run, result, *, client, finished_at: None,
        )

    assert outcome.status == "completed"
    assert pipeline_calls[0]["sales_header"] == "sku,date,units_sold"
    assert pipeline_calls[0]["item_master_header"] == "sku,supplier,unit_cost,case_pack,moq,lead_time_days"


def test_normalize_upload_content_rejects_ambiguous_legacy_mappings() -> None:
    upload = QueuedUpload(
        kind="sales",
        original_filename="sales.csv",
        storage_path="org/run/sales.csv",
        column_mapping={
            "sku": "Item",
            "date": "Item",
            "units_sold": "Units",
        },
        validation_summary={},
    )

    with pytest.raises(ValueError, match="Item.*multiple canonical fields"):
        normalize_upload_content(
            kind="sales",
            upload=upload,
            raw_content="Item,Units\nROPE-01,4\n",
        )


def test_normalize_upload_content_rejects_duplicate_mapped_source_headers() -> None:
    upload = QueuedUpload(
        kind="sales",
        original_filename="sales.csv",
        storage_path="org/run/sales.csv",
        column_mapping={
            "sku": "sku_code",
            "date": "sold on",
            "units_sold": "units",
        },
        validation_summary={},
    )

    with pytest.raises(ValueError, match="sku_code.*appears more than once"):
        normalize_upload_content(
            kind="sales",
            upload=upload,
            raw_content="sku_code,sku_code,sold on,units\nROPE-01,BAD,2026-04-01,4\n",
        )


def build_queued_run(
    *,
    item_master_mapping: dict[str, str] | None = None,
) -> QueuedRun:
    return QueuedRun(
        cash_budget=180.0,
        created_at="2026-04-10T08:00:00.000Z",
        created_by="11111111-1111-1111-1111-111111111111",
        id="44444444-4444-4444-4444-444444444444",
        org_id="00000000-0000-0000-0000-000000000001",
        review_period_days=14,
        default_lead_time_days=21,
        risk_mode="aggressive",
        supplier_name="North Dock Supply",
        target_service_level=0.95,
        uploads=[
            QueuedUpload(
                kind="sales",
                original_filename="sales.csv",
                storage_path="org/run/sales.csv",
                column_mapping={
                    "sku": "sku_code",
                    "date": "sold on",
                    "units_sold": "units",
                },
                validation_summary={},
            ),
            QueuedUpload(
                kind="inventory",
                original_filename="inventory.csv",
                storage_path="org/run/inventory.csv",
                column_mapping={"sku": "sku", "on_hand": "on_hand"},
                validation_summary={},
            ),
            QueuedUpload(
                kind="inbound",
                original_filename="inbound.csv",
                storage_path="org/run/inbound.csv",
                column_mapping={"sku": "sku", "qty": "qty", "eta_date": "eta_date"},
                validation_summary={},
            ),
            QueuedUpload(
                kind="item_master",
                original_filename="item_master.csv",
                storage_path="org/run/item_master.csv",
                column_mapping=item_master_mapping
                or {
                    "sku": "sku",
                    "supplier": "vendor",
                    "unit_cost": "unit_cost",
                    "case_pack": "case_pack",
                    "moq": "moq",
                    "lead_time_days": "lead_time_days",
                },
                validation_summary={},
            ),
        ],
    )


def record_pipeline_call(calls: list[dict[str, Any]]):
    def _run_pipeline(
        *,
        sales_csv: Path,
        inventory_csv: Path,
        inbound_csv: Path,
        item_master_csv: Path,
        settings,
    ) -> object:
        calls.append(
            {
                "sales_header": sales_csv.read_text(encoding="utf-8").splitlines()[0],
                "inventory_header": inventory_csv.read_text(encoding="utf-8").splitlines()[0],
                "inbound_content": inbound_csv.read_text(encoding="utf-8"),
                "inbound_header": inbound_csv.read_text(encoding="utf-8").splitlines()[0],
                "item_master_header": item_master_csv.read_text(encoding="utf-8").splitlines()[0],
                "supplier_name": settings.supplier_name,
                "default_lead_time_days": settings.default_lead_time_days,
            }
        )
        return {"summary": "ok"}

    return _run_pipeline


@dataclass
class FakeQueueClient:
    queued_run: QueuedRun | None
    uploads_by_path: dict[str, bytes]
    downloaded_paths: list[str] = None  # type: ignore[assignment]
    updated_runs: list[tuple[str, dict[str, object]]] = None  # type: ignore[assignment]

    def __post_init__(self) -> None:
        self.downloaded_paths = []
        self.updated_runs = []

    def claim_next_queued_run(self, *, worker_id: str, now: datetime) -> QueuedRun | None:
        assert worker_id == "worker-1"
        assert now.tzinfo is not None
        return self.queued_run

    def download_upload(self, storage_path: str) -> bytes:
        self.downloaded_paths.append(storage_path)
        return self.uploads_by_path[storage_path]

    def update_run(self, run_id: str, values: dict[str, object]) -> None:
        self.updated_runs.append((run_id, values))
