import argparse
import json
import os
import socket
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory

from stow_worker.config import RunSettings
from stow_worker.job_runner import run_local_pipeline
from stow_worker.queue_worker import process_next_run
from stow_worker.result_writer import persist_pipeline_result
from stow_worker.supabase_client import SupabaseWorkerClient


def main() -> None:
    args = _parse_args()

    if args.command == "poll":
        run_poller(args)
        return

    result = run_local_pipeline(
        sales_csv=args.sales,
        inventory_csv=args.inventory,
        inbound_csv=args.inbound,
        item_master_csv=args.item_master,
        settings=RunSettings(
            supplier_name=args.supplier,
            cash_budget=args.cash_budget,
            default_lead_time_days=args.default_lead_time_days,
            review_period_days=args.review_period_days,
            target_service_level=args.service_level,
            risk_mode=args.risk_mode,
        ),
    )
    print(json.dumps(result.summary, indent=2))


def _parse_args() -> argparse.Namespace:
    argv = sys.argv[1:]
    normalized_argv = argv if argv[:1] in (["sample"], ["poll"]) else ["sample", *argv]

    parser = argparse.ArgumentParser(description="Run the Stow optimization worker.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    sample_parser = subparsers.add_parser("sample", help="Run the local fixture pipeline.")
    sample_parser.add_argument("--sales", required=True, type=Path)
    sample_parser.add_argument("--inventory", required=True, type=Path)
    sample_parser.add_argument("--inbound", type=Path)
    sample_parser.add_argument("--item-master", required=True, type=Path)
    sample_parser.add_argument("--supplier", required=True)
    sample_parser.add_argument("--cash-budget", required=True, type=float)
    sample_parser.add_argument("--default-lead-time-days", default=14, type=int)
    sample_parser.add_argument("--review-period-days", default=14, type=int)
    sample_parser.add_argument("--service-level", default=0.95, type=float)
    sample_parser.add_argument(
        "--risk-mode", choices=["conservative", "aggressive"], default="conservative"
    )

    poll_parser = subparsers.add_parser("poll", help="Poll queued runs from Supabase.")
    poll_parser.add_argument("--once", action="store_true")
    poll_parser.add_argument(
        "--interval-seconds",
        default=float(os.environ.get("WORKER_POLL_SECONDS", "5")),
        type=float,
    )
    poll_parser.add_argument("--worker-id", default=socket.gethostname())

    return parser.parse_args(normalized_argv)


def run_poller(args: argparse.Namespace) -> None:
    client = SupabaseWorkerClient.from_env()

    while True:
        with TemporaryDirectory() as temp_dir:
            outcome = process_next_run(
                client=client,
                worker_id=args.worker_id,
                now=_utc_now(),
                workdir=Path(temp_dir),
                persist_result=lambda run, result, *, client, finished_at: persist_pipeline_result(
                    run_id=run.id,
                    pipeline_result=result,
                    client=client,
                    finished_at=finished_at,
                ),
            )

        print(json.dumps({"status": outcome.status, "run_id": outcome.run_id}))
        if args.once:
            return

        time.sleep(args.interval_seconds)


def _utc_now():
    from datetime import datetime, timezone

    return datetime.now(timezone.utc)


if __name__ == "__main__":
    main()
