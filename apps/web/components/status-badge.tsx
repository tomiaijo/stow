import clsx from "clsx";

import { runStatusCopy } from "@/lib/demo-data";
import type { RunStatus } from "@stow/shared";

const toneByStatus: Record<RunStatus, string> = {
  completed:
    "border border-[color:rgba(31,116,103,0.18)] bg-[color:var(--sage-soft)] text-[color:var(--sage-deep)]",
  draft:
    "border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] text-[color:var(--ink-soft)]",
  failed:
    "border border-[color:rgba(180,35,24,0.14)] bg-[color:var(--danger-soft)] text-[color:var(--danger)]",
  processing:
    "border border-[color:rgba(165,105,59,0.16)] bg-[color:var(--copper-soft)] text-[color:var(--copper-deep)]",
  queued:
    "border border-[color:rgba(20,56,72,0.14)] bg-[color:var(--dock-soft)] text-[color:var(--dock)]",
};

export function StatusBadge({ status }: { status: RunStatus }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[0.6875rem] font-medium tracking-wide",
        toneByStatus[status],
      )}
    >
      {runStatusCopy[status]}
    </span>
  );
}
