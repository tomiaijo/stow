"use client";

import { type ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { StatusBadge } from "@/components/status-badge";
import {
  formatEuroValue,
  getPersistedRunById,
  type PersistedRunRecord,
} from "@/lib/run-persistence";
import type { SupabaseRunDetail } from "@/lib/supabase-runs";
import { uploadKinds } from "@/lib/upload-flow";

const manifestTableClassName = "min-w-[720px] w-full border-collapse";
const recommendationTableClassName = "min-w-[960px] w-full border-collapse";
const tableHeaderCellClassName = "px-4 py-3 font-medium whitespace-nowrap";
const tableCellClassName = "px-4 py-3.5 text-[color:var(--ink-soft)]";
const panelClassName = "border-b border-[color:var(--line-soft)] pb-4";
const sidePanelClassName =
  "min-w-0 border-t border-[color:var(--line-soft)] pt-5 xl:sticky xl:top-6 xl:border-l xl:border-t-0 xl:pl-6";
const mutedBlockClassName =
  "mt-1 rounded-[10px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] p-4 leading-6 text-[color:var(--ink-soft)]";
const responsiveTableShellClassName =
  "-mx-4 -my-2 overflow-x-auto whitespace-nowrap sm:-mx-6 lg:-mx-8";
const responsiveTableInnerClassName =
  "inline-block min-w-full px-4 py-2 align-middle sm:px-6 lg:px-8";

type RunPageContentProps = {
  initialRunDetail?: SupabaseRunDetail | null;
  runId: string;
};

type CompletedSupabaseRunDetail = SupabaseRunDetail & {
  status: "completed";
  summary: NonNullable<SupabaseRunDetail["summary"]>;
};

type SummaryItem = {
  detail?: string;
  label: string;
  value: string;
};

export function RunPageContent({ initialRunDetail = null, runId }: RunPageContentProps) {
  const router = useRouter();
  const [persistedRun, setPersistedRun] = useState<PersistedRunRecord | null | undefined>(
    undefined,
  );

  useEffect(() => {
    setPersistedRun(getPersistedRunById(runId));
  }, [runId]);

  useEffect(() => {
    if (!initialRunDetail || !shouldPollRunStatus(initialRunDetail.status)) {
      return;
    }

    const intervalId = window.setInterval(() => {
      router.refresh();
    }, 5_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [initialRunDetail, router]);

  if (initialRunDetail) {
    return <SupabaseRunContent run={initialRunDetail} />;
  }

  if (persistedRun === undefined) {
    return (
      <section className="rounded-[12px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] px-5 py-4 text-sm text-[color:var(--ink-soft)]">
        Loading run...
      </section>
    );
  }

  if (persistedRun) {
    return <QueuedRunContent run={persistedRun} />;
  }

  return <MissingRunContent runId={runId} />;
}

function shouldPollRunStatus(status: SupabaseRunDetail["status"]): boolean {
  return status === "queued" || status === "processing";
}

function SupabaseRunContent({ run }: { run: SupabaseRunDetail }) {
  if (run.status === "completed" && run.summary) {
    return (
      <CompletedSupabaseRunContent
        run={{
          ...run,
          status: "completed",
          summary: run.summary,
        }}
      />
    );
  }

  return <ActiveSupabaseRunContent run={run} />;
}

function CompletedSupabaseRunContent({ run }: { run: CompletedSupabaseRunDetail }) {
  const [selectedSku, setSelectedSku] = useState(run.recommendations[0]?.sku ?? "");
  const selectedRecommendation =
    run.recommendations.find((recommendation) => recommendation.sku === selectedSku) ??
    run.recommendations[0] ??
    null;

  return (
    <>
      <section data-testid="run-header-shell" className={panelClassName}>
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.24em] text-[color:var(--ink-soft)]">
              {run.id.slice(0, 8)}
            </p>
            <h2 className="mt-2 text-[1.7rem] font-semibold tracking-tight text-[color:var(--ink)] sm:text-[1.95rem]">
              {run.supplierName}
            </h2>
            <p className="mt-2 max-w-[68ch] text-sm text-[color:var(--ink-soft)]">
              The order is ready. Inspect a SKU to see why it made the cut, what risk it covers,
              and what the budget left behind.
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 md:items-end">
            <StatusBadge status={run.status} />
            <a
              className="inline-flex items-center rounded-[10px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] transition hover:border-[color:var(--line-strong)]"
              href={`/api/runs/${run.id}/export`}
            >
              Download CSV
            </a>
          </div>
        </div>

        <SummaryRail
          columnsClassName="lg:grid-cols-5"
          items={[
            { label: "Spend", value: run.summary.totalSpendUsed },
            { label: "Lines", value: run.summary.skuCount },
            { label: "Shortages covered", value: run.summary.expectedStockoutsAvoided },
            { label: "Margin held", value: run.summary.projectedMarginProtected },
            { label: "Budget", value: formatEuroValue(run.cashBudget) },
          ]}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <TableShell label="Order lines" title="Recommended order by SKU">
          <table className={recommendationTableClassName}>
            <thead className="text-left">
              <tr className="text-sm text-[color:var(--ink-soft)]">
                <th className={tableHeaderCellClassName}>SKU</th>
                <th className={tableHeaderCellClassName}>Recommended qty</th>
                <th className={tableHeaderCellClassName}>Unit cost</th>
                <th className={tableHeaderCellClassName}>Spend</th>
                <th className={tableHeaderCellClassName}>Current cover</th>
                <th className={tableHeaderCellClassName}>Projected cover</th>
                <th className={tableHeaderCellClassName}>No-order stockout</th>
                <th className={tableHeaderCellClassName}>Risk</th>
                <th className={tableHeaderCellClassName}>Reason</th>
              </tr>
            </thead>
            <tbody>
              {run.recommendations.map((recommendation) => (
                <tr
                  key={recommendation.sku}
                  className="border-t border-[color:var(--line-soft)] text-sm transition hover:bg-[color:var(--panel-muted)]"
                >
                  <td className="px-4 py-3.5 font-medium text-[color:var(--ink)]">
                    <button
                      aria-label={`Inspect ${recommendation.sku}`}
                      className="rounded-[10px] px-2 py-1 text-left transition hover:bg-[color:var(--panel-muted)]"
                      onClick={() => setSelectedSku(recommendation.sku)}
                      type="button"
                    >
                      {recommendation.sku}
                    </button>
                  </td>
                  <td className="px-4 py-3.5 text-[color:var(--ink)]">
                    {recommendation.recommendedQty}
                  </td>
                  <td className={tableCellClassName}>{recommendation.unitCost}</td>
                  <td className={tableCellClassName}>{recommendation.spend}</td>
                  <td className={tableCellClassName}>{recommendation.currentCoverDays}</td>
                  <td className={tableCellClassName}>
                    {recommendation.projectedCoverAfterOrder}
                  </td>
                  <td className={tableCellClassName}>
                    {recommendation.projectedStockoutDateIfNoOrder ?? "Not projected"}
                  </td>
                  <td className={tableCellClassName}>{recommendation.stockoutRisk ?? "n/a"}</td>
                  <td className="min-w-[16rem] px-4 py-3.5 text-[color:var(--ink-soft)]">
                    {recommendation.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>

        <SidePanel label="Line detail" title={selectedRecommendation ? "Selected SKU" : run.supplierName}>
          {selectedRecommendation ? (
            <>
              <p className="text-sm font-medium text-[color:var(--ink)]">
                Inspecting {selectedRecommendation.sku}
              </p>
              <p className="mt-2 text-sm leading-6 text-[color:var(--ink-soft)]">
                {selectedRecommendation.counterfactual}
              </p>

              <dl className="mt-6 space-y-4 text-sm">
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Selected forecast model</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.selectedForecastModel}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Recent sales summary</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.recentSalesSummary}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Current position</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.currentStock} units on hand with{" "}
                    {selectedRecommendation.currentCoverDays} of current cover.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Protection window demand</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.forecastDemandOverProtectionWindow}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Inbound before horizon</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.inboundBeforeHorizon} units inbound before the horizon.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">
                    Projected stockout without PO
                  </dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.projectedStockoutDateIfNoOrder ?? "Not projected"}
                    {selectedRecommendation.stockoutRisk
                      ? ` (${selectedRecommendation.stockoutRisk} risk)`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Why this quantity</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {selectedRecommendation.reason}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[color:var(--ink)]">Run-level constraint</dt>
                  <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                    {run.summary.bindingConstraint}. Cash budget {formatEuroValue(run.cashBudget)}.
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="text-sm leading-6 text-[color:var(--ink-soft)]">
              This review finished without any recommended lines.
            </p>
          )}
        </SidePanel>
      </section>
    </>
  );
}

function ActiveSupabaseRunContent({ run }: { run: SupabaseRunDetail }) {
  const contextTitle = run.summary ? "What shaped this buy" : "What happens next";
  const contextDetail = run.summary
    ? `${run.summary.bindingConstraint} was the tightest limit. The recommendation favored the lines that protected the most value first.`
    : "Come back here for the order table and line-by-line explanations once the run is complete.";

  return (
    <>
      <section data-testid="run-header-shell" className={panelClassName}>
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.24em] text-[color:var(--ink-soft)]">
              {run.id.slice(0, 8)}
            </p>
            <h2 className="mt-2 text-[1.7rem] font-semibold tracking-tight text-[color:var(--ink)] sm:text-[1.95rem]">
              {statusTitleByRunStatus[run.status]}
            </h2>
            <p className="mt-3 max-w-[68ch] text-sm text-[color:var(--ink-soft)]">
              {describeSupabaseRunStatus(run)}
            </p>
          </div>
          <StatusBadge status={run.status} />
        </div>

        <SummaryRail
          columnsClassName="lg:grid-cols-4"
          items={[
            { label: "Supplier", value: run.supplierName },
            { label: "Budget", value: formatEuroValue(run.cashBudget) },
            { label: "Uploads", value: String(run.uploads.length) },
            { label: "Review window", value: `${run.reviewPeriodDays}d` },
          ]}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <TableShell label="Source files" title={`Files for ${run.supplierName}`}>
          <table className={manifestTableClassName}>
            <thead className="text-left">
              <tr className="text-sm text-[color:var(--ink-soft)]">
                <th className={tableHeaderCellClassName}>Upload</th>
                <th className={tableHeaderCellClassName}>Source file</th>
                <th className={tableHeaderCellClassName}>Rows</th>
              </tr>
            </thead>
            <tbody>
              {run.uploads.map((upload) => (
                <tr
                  key={upload.kind}
                  className="border-t border-[color:var(--line-soft)] text-sm transition hover:bg-[color:var(--panel-muted)]"
                >
                  <td className="px-4 py-3.5 font-medium text-[color:var(--ink)]">
                    {lookupUploadLabel(upload.kind)}
                  </td>
                  <td className={tableCellClassName}>{upload.originalFilename}</td>
                  <td className={tableCellClassName}>{upload.rowCount ?? "n/a"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>

        <SidePanel label="Run detail" title={run.supplierName}>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-medium text-[color:var(--ink)]">Status</dt>
              <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                {statusTitleByRunStatus[run.status]}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[color:var(--ink)]">Risk mode</dt>
              <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                {run.riskMode === "aggressive" ? "Aggressive" : "Conservative"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[color:var(--ink)]">Target service level</dt>
              <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                {Math.round(run.targetServiceLevel * 100)}%
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[color:var(--ink)]">{contextTitle}</dt>
              <dd className={mutedBlockClassName}>{contextDetail}</dd>
            </div>
          </dl>
        </SidePanel>
      </section>
    </>
  );
}

function QueuedRunContent({ run }: { run: PersistedRunRecord }) {
  return (
    <>
      <section data-testid="run-header-shell" className={panelClassName}>
        <div>
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.24em] text-[color:var(--ink-soft)]">
            {run.id.slice(0, 8)}
          </p>
            <h2 className="mt-2 text-[1.7rem] font-semibold tracking-tight text-[color:var(--ink)] sm:text-[1.95rem]">
              Waiting to calculate
            </h2>
            <p className="mt-3 max-w-[68ch] text-sm text-[color:var(--ink-soft)]">
              The files and settings are ready. The order will appear here as soon as calculation
              finishes.
            </p>
        </div>

        <SummaryRail
          columnsClassName="lg:grid-cols-4"
          items={[
            { label: "Budget", value: formatEuroValue(run.cashBudget) },
            { detail: "Inputs ready to use", label: "Uploads", value: String(run.uploads.length) },
            { label: "Review window", value: `${run.reviewPeriodDays}d` },
            {
              label: "Service level",
              value: `${Math.round(run.targetServiceLevel * 100)}%`,
            },
          ]}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <TableShell label="Source files" title={`Files for ${run.supplierName}`}>
          <table className={manifestTableClassName}>
            <thead className="text-left">
              <tr className="text-sm text-[color:var(--ink-soft)]">
                <th className={tableHeaderCellClassName}>Upload</th>
                <th className={tableHeaderCellClassName}>Source file</th>
                <th className={tableHeaderCellClassName}>Rows</th>
              </tr>
            </thead>
            <tbody>
              {run.uploads.map((upload) => (
                <tr
                  key={upload.kind}
                  className="border-t border-[color:var(--line-soft)] text-sm transition hover:bg-[color:var(--panel-muted)]"
                >
                  <td className="px-4 py-3.5 font-medium text-[color:var(--ink)]">
                    {lookupUploadLabel(upload.kind)}
                  </td>
                  <td className={tableCellClassName}>{upload.originalFilename}</td>
                  <td className={tableCellClassName}>{upload.rowCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>

        <SidePanel label="Run detail" title={run.supplierName}>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-medium text-[color:var(--ink)]">Status</dt>
              <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">Waiting to calculate</dd>
            </div>
            <div>
              <dt className="font-medium text-[color:var(--ink)]">Risk mode</dt>
              <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                {run.riskMode === "aggressive" ? "Aggressive" : "Conservative"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[color:var(--ink)]">Target service level</dt>
              <dd className="mt-1 leading-6 text-[color:var(--ink-soft)]">
                {Math.round(run.targetServiceLevel * 100)}%
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[color:var(--ink)]">What happens next</dt>
              <dd className={mutedBlockClassName}>
                You can leave this page and come back from Runs when the order is ready to review.
              </dd>
            </div>
          </dl>
        </SidePanel>
      </section>
    </>
  );
}

const statusTitleByRunStatus: Record<SupabaseRunDetail["status"], string> = {
  completed: "Recommendation ready",
  draft: "Saved draft",
  failed: "Needs attention",
  processing: "Calculating recommendation",
  queued: "Waiting to calculate",
};

function describeSupabaseRunStatus(run: SupabaseRunDetail): string {
  if (run.status === "failed" && run.errorMessage) {
    return run.errorMessage;
  }

  if (run.status === "processing") {
    return "We're calculating the recommendation now. You can leave this page and check back in a moment.";
  }

  if (run.status === "queued") {
    return "This run is waiting to start. The files and settings are already saved.";
  }

  if (run.status === "draft") {
    return "This run was saved before calculation started.";
  }

  return "This recommendation is ready to review.";
}

function MissingRunContent({ runId }: { runId: string }) {
  return (
    <section data-testid="run-header-shell" className={panelClassName}>
      <div>
        <p className="font-mono text-[0.6875rem] uppercase tracking-[0.24em] text-[color:var(--ink-soft)]">
          {runId.slice(0, 8) || "Run"}
        </p>
        <h2 className="mt-2 text-[1.7rem] font-semibold tracking-tight text-[color:var(--ink)] sm:text-[1.95rem]">
          Run not found
        </h2>
        <p className="mt-3 max-w-[68ch] text-sm text-[color:var(--ink-soft)]">
          This run is not available in the current workspace or browser session. Open a run from
          the desk to review saved files, status, and recommendations.
        </p>
        <Link
          href="/runs"
          className="mt-5 inline-flex items-center rounded-[10px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] px-4 py-2.5 text-sm font-medium text-[color:var(--ink)] transition hover:border-[color:var(--line-strong)]"
        >
          Back to runs
        </Link>
      </div>
    </section>
  );
}

function SummaryRail({
  columnsClassName,
  items,
}: {
  columnsClassName: string;
  items: SummaryItem[];
}) {
  return (
    <div
      data-testid="run-summary-rail"
      className={`grid grid-cols-2 divide-y divide-[color:var(--line-soft)] border-y border-[color:var(--line-soft)] lg:divide-x lg:divide-y-0 ${columnsClassName}`}
    >
      {items.map((item) => (
        <div key={item.label} className="py-4">
          <p className="truncate text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]">
            {item.label}
          </p>
          <p className="mt-2 font-display tabular-nums text-[1.7rem] text-[color:var(--ink)]">
            {item.value}
          </p>
          {item.detail ? (
            <p className="mt-2 text-sm text-[color:var(--ink-soft)]">{item.detail}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function TableShell({
  children,
  label,
  title,
}: {
  children: ReactNode;
  label: string;
  title: string;
}) {
  return (
    <section className="min-w-0">
      <div className="border-b border-[color:var(--line-soft)] pb-4">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]">
          {label}
        </p>
        <h2 className="mt-2 font-display text-[1.55rem] text-[color:var(--ink)]">
          {title}
        </h2>
      </div>
      <div className={responsiveTableShellClassName}>
        <div className={responsiveTableInnerClassName}>{children}</div>
      </div>
    </section>
  );
}

function SidePanel({
  children,
  label,
  title,
}: {
  children: ReactNode;
  label: string;
  title: string;
}) {
  return (
    <aside data-testid="run-detail-rail" className={sidePanelClassName}>
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]">
        {label}
      </p>
      <h3 className="mt-2 font-display text-[1.55rem] text-[color:var(--ink)]">
        {title}
      </h3>
      <div className="mt-4">{children}</div>
    </aside>
  );
}

function lookupUploadLabel(kind: string) {
  return uploadKinds.find((config) => config.kind === kind)?.label ?? kind;
}
