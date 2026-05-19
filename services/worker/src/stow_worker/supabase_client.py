from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Literal
from urllib import error, parse, request

RiskMode = Literal["conservative", "aggressive"]
UploadKind = Literal["sales", "inventory", "inbound", "item_master"]


@dataclass(frozen=True)
class QueuedUpload:
    kind: UploadKind
    original_filename: str
    storage_path: str
    column_mapping: dict[str, str]
    validation_summary: dict[str, Any]


@dataclass(frozen=True)
class QueuedRun:
    cash_budget: float
    created_at: str
    created_by: str
    default_lead_time_days: int
    id: str
    org_id: str
    review_period_days: int
    risk_mode: RiskMode
    supplier_name: str
    target_service_level: float
    uploads: list[QueuedUpload]


class SupabaseWorkerClient:
    def __init__(self, *, supabase_url: str, service_role_key: str) -> None:
        self.supabase_url = supabase_url.rstrip("/")
        self.service_role_key = service_role_key

    @classmethod
    def from_env(cls) -> "SupabaseWorkerClient":
        _load_dotenv(Path(".env"))
        _load_dotenv(Path("../../apps/web/.env.local"))
        _load_dotenv(Path("../../.env"))
        url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

        if not url or not key:
            raise RuntimeError(
                "SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY "
                "must be configured for the worker."
            )

        return cls(supabase_url=url, service_role_key=key)

    def claim_next_queued_run(self, *, worker_id: str, now: datetime) -> QueuedRun | None:
        rows = self._request_json(
            "GET",
            "/rest/v1/runs",
            query={
                "status": "eq.queued",
                "locked_at": "is.null",
                "order": "created_at.asc",
                "limit": "1",
                "select": (
                    "id, org_id, created_at, created_by, supplier_name, cash_budget, "
                    "default_lead_time_days, review_period_days, target_service_level, risk_mode, "
                    "uploads(kind, storage_path, original_filename, column_mapping, validation_summary)"
                ),
            },
        )
        if not rows:
            return None

        run_row = rows[0]
        updated_rows = self._request_json(
            "PATCH",
            "/rest/v1/runs",
            query={
                "id": f"eq.{run_row['id']}",
                "status": "eq.queued",
                "locked_at": "is.null",
            },
            json_body={
                "locked_at": now.isoformat(),
                "locked_by": worker_id,
                "started_at": now.isoformat(),
                "status": "processing",
            },
            prefer="return=representation",
        )
        if not updated_rows:
            return None

        return _parse_queued_run(run_row)

    def download_upload(self, storage_path: str) -> bytes:
        return self._request_bytes(
            "GET",
            f"/storage/v1/object/run-uploads/{parse.quote(storage_path, safe='/')}",
        )

    def replace_rows(self, *, table: str, run_id: str, rows: list[dict[str, Any]]) -> None:
        self._request_json(
            "DELETE",
            f"/rest/v1/{table}",
            query={"run_id": f"eq.{run_id}"},
            prefer="return=minimal",
        )
        if not rows:
            return

        self._request_json(
            "POST",
            f"/rest/v1/{table}",
            json_body=rows,
            prefer="return=minimal",
        )

    def update_run(self, run_id: str, values: dict[str, Any]) -> None:
        self._request_json(
            "PATCH",
            "/rest/v1/runs",
            query={"id": f"eq.{run_id}"},
            json_body=values,
            prefer="return=minimal",
        )

    def _request_json(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, str] | None = None,
        json_body: Any | None = None,
        prefer: str | None = None,
    ) -> Any:
        response = self._request(method, path, query=query, json_body=json_body, prefer=prefer)
        if not response:
            return None
        return json.loads(response.decode("utf-8"))

    def _request_bytes(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, str] | None = None,
    ) -> bytes:
        return self._request(method, path, query=query)

    def _request(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, str] | None = None,
        json_body: Any | None = None,
        prefer: str | None = None,
    ) -> bytes:
        url = f"{self.supabase_url}{path}"
        if query:
            url = f"{url}?{parse.urlencode(query, quote_via=parse.quote)}"

        body = json.dumps(json_body).encode("utf-8") if json_body is not None else None
        headers = {
            "apikey": self.service_role_key,
            "Accept": "application/json",
        }
        if body is not None:
            headers["Content-Type"] = "application/json"
        if self.service_role_key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {self.service_role_key}"
        if prefer:
            headers["Prefer"] = prefer

        req = request.Request(url=url, data=body, headers=headers, method=method)

        try:
            with request.urlopen(req) as response:
                return response.read()
        except error.HTTPError as exc:
            payload = exc.read().decode("utf-8", errors="ignore")
            if payload:
                try:
                    parsed = json.loads(payload)
                    if isinstance(parsed, dict) and parsed.get("message"):
                        raise RuntimeError(parsed["message"]) from exc
                except json.JSONDecodeError:
                    pass
            raise RuntimeError(
                f"Supabase request failed with status {exc.code} for {method} {path}."
            ) from exc


def _parse_queued_run(payload: dict[str, Any]) -> QueuedRun:
    return QueuedRun(
        cash_budget=float(payload["cash_budget"]),
        created_at=str(payload["created_at"]),
        created_by=str(payload["created_by"]),
        default_lead_time_days=int(payload.get("default_lead_time_days") or 14),
        id=str(payload["id"]),
        org_id=str(payload["org_id"]),
        review_period_days=int(payload["review_period_days"]),
        risk_mode=str(payload["risk_mode"]),
        supplier_name=str(payload["supplier_name"]),
        target_service_level=float(payload["target_service_level"]),
        uploads=[
            QueuedUpload(
                kind=str(upload["kind"]),
                original_filename=str(upload["original_filename"]),
                storage_path=str(upload["storage_path"]),
                column_mapping=dict(upload.get("column_mapping") or {}),
                validation_summary=dict(upload.get("validation_summary") or {}),
            )
            for upload in payload.get("uploads", [])
        ],
    )


def _load_dotenv(path: Path) -> None:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except FileNotFoundError:
        return

    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue

        key, raw_value = stripped.split("=", 1)
        key = key.strip()
        if not key or key in os.environ:
            continue

        value = raw_value.strip()
        if (
            (value.startswith('"') and value.endswith('"'))
            or (value.startswith("'") and value.endswith("'"))
        ):
            value = value[1:-1]

        os.environ[key] = value
