"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";

import { StatusBadge } from "@/components/status-badge";
import {
  localRunPacketsStorageKey,
  toRunsDeskRows,
  type PersistedRunRecord,
  type RunsDeskRow,
} from "@/lib/run-persistence";
import type { RunSummary } from "@stow/shared";

type InitialRunsDeskRow = RunSummary & {
  cashBudget: string;
  createdBy: string;
  isPersistedLocally?: false;
  latestConstraint: string;
};

type RunsDeskProps = {
  createdRunId?: string | null;
  initialRuns: InitialRunsDeskRow[];
};

type DeskRow = InitialRunsDeskRow | RunsDeskRow;

export function RunsDesk({ createdRunId = null, initialRuns }: RunsDeskProps) {
  const persistedRunsSnapshot = useSyncExternalStore(
    subscribeToPersistedRuns,
    getPersistedRunsSnapshot,
    () => null,
  );
  const persistedRows = useMemo(
    () => toRunsDeskRows(parsePersistedRunsSnapshot(persistedRunsSnapshot)),
    [persistedRunsSnapshot],
  );
  const initialRows = useMemo(
    () => initialRuns.map((run) => ({ ...run, isPersistedLocally: false as const })),
    [initialRuns],
  );

  const rows = useMemo(
    (): DeskRow[] => {
      const deduplicatedRows = new Map<string, DeskRow>();

      for (const run of persistedRows) {
        deduplicatedRows.set(run.id, run);
      }

      for (const run of initialRows) {
        deduplicatedRows.set(run.id, run);
      }

      return [...deduplicatedRows.values()].sort((left, right) =>
        right.createdAt.localeCompare(left.createdAt),
      );
    },
    [initialRows, persistedRows],
  );
  const createdRun =
    persistedRows.find((run) => run.id === createdRunId) ??
    rows.find((run) => run.id === createdRunId) ??
    null;

  return (
    <>
      {createdRun ? (
        <div className="mx-4 mb-4 mt-4 rounded-[10px] border border-[color:rgba(31,116,103,0.18)] bg-[color:var(--sage-soft)] px-4 py-3 text-sm leading-6 text-[color:var(--ink-soft)] sm:mx-5">
          <p className="font-medium text-[color:var(--ink)]">Run queued</p>
          <p className="mt-1.5">
            {createdRun.supplierName} is in the queue now. Open it to follow the run from waiting
            to ready.
          </p>
        </div>
      ) : null}

      <div
        data-testid="runs-table-shell"
        className="overflow-x-auto"
      >
        <table className="min-w-[720px] w-full border-collapse">
          <thead className="border-b border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] text-left">
            <tr className="text-sm text-[color:var(--ink-soft)]">
              <th className="px-4 py-3 font-medium whitespace-nowrap">Supplier</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Budget</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Limiter</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Buyer</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((run) => (
                <tr
                  key={run.id}
                  className="border-t border-[color:var(--line-soft)] text-sm text-[color:var(--ink)] transition hover:bg-[color:rgba(19,24,30,0.03)]"
                >
                  <td className="px-4 py-4">
                    <div className="min-w-0">
                      <Link
                        href={`/runs/${run.id}`}
                        className="font-medium text-[color:var(--ink)] hover:text-[color:var(--dock)]"
                      >
                        {run.supplierName ?? "Unassigned supplier"}
                      </Link>
                      {"isPersistedLocally" in run && run.isPersistedLocally ? (
                        <p className="mt-1 text-[0.8125rem] text-[color:var(--ink-soft)]">
                          Saved in this browser
                        </p>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-4 tabular-nums text-[color:var(--ink-soft)]">
                    {run.cashBudget}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={run.status} />
                  </td>
                  <td className="px-4 py-4 text-[color:var(--ink-soft)]">
                    {run.latestConstraint}
                  </td>
                  <td className="max-w-[14rem] break-normal px-4 py-4 [overflow-wrap:anywhere] text-[color:var(--ink-soft)]">
                    {run.createdBy}
                  </td>
                </tr>
              ))
            ) : (
              <tr className="border-t border-[color:var(--line-soft)] text-sm">
                <td colSpan={5} className="px-4 py-8">
                  <p className="font-medium text-[color:var(--ink)]">No runs yet.</p>
                  <p className="mt-2 text-[color:var(--ink-soft)]">
                    Queue a supplier to create the first order run for this workspace.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function getPersistedRunsSnapshot(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem(localRunPacketsStorageKey);
}

function parsePersistedRunsSnapshot(rawValue: string | null): PersistedRunRecord[] {
  if (!rawValue) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawValue);
    return Array.isArray(parsed) ? (parsed as PersistedRunRecord[]) : [];
  } catch {
    return [];
  }
}

function subscribeToPersistedRuns(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const handleStorage = () => {
    onStoreChange();
  };

  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener("storage", handleStorage);
  };
}
