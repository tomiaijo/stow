import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { ConstraintStrip } from "@/components/constraint-strip";
import { RunsDesk } from "@/components/runs-desk";
import {
  getActiveOrganizationContext,
  type ActiveOrganizationClient,
} from "@/lib/active-organization";
import { requireVerifiedAuthSession } from "@/lib/auth-session";
import { dashboardMetrics, runSummaries } from "@/lib/demo-data";
import {
  createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";
import { listRunsFromSupabase, type SupabaseRunsClient } from "@/lib/supabase-runs";
import type { RunStatus } from "@stow/shared";

export const metadata: Metadata = {
  title: "Runs",
};

export const dynamic = "force-dynamic";

type RunsDeskInitialRow = {
  cashBudget: string;
  createdAt: string;
  createdBy: string;
  id: string;
  latestConstraint: string;
  orgId: string;
  status: RunStatus;
  supplierName: string | null;
};

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{ createdRunId?: string }>;
}) {
  const { createdRunId } = await searchParams;
  const authSession = await requireVerifiedAuthSession("/runs");
  const activeOrganization =
    hasSupabaseEnv && authSession
      ? await getActiveOrganizationContext(
          createSupabaseAuthenticatedServerClient(
            authSession.accessToken,
          ) as unknown as ActiveOrganizationClient,
          authSession.user,
        )
      : null;

  if (hasSupabaseEnv && !activeOrganization) {
    redirect("/setup");
  }

  const initialRuns = await loadInitialRuns(
    authSession?.accessToken ?? null,
    activeOrganization?.orgId ?? null,
  );

  return (
    <AppShell active="runs">
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_292px] xl:items-start">
        <div className="min-w-0 space-y-4">
          <ConstraintStrip
            label="Today"
            value="Cash budget"
            detail="The last completed order used nearly the full budget, so spend is still the first limiter to inspect."
          />

          <section className="overflow-hidden rounded-[12px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)]">
            <div className="flex flex-col gap-3 border-b border-[color:var(--line-soft)] px-4 py-4 sm:px-5 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-[1.55rem] font-semibold tracking-tight text-[color:var(--ink)] sm:text-[1.72rem]">
                  Open runs
                </h2>
                <p className="mt-2 max-w-[58ch] text-sm leading-6 text-[color:var(--ink-soft)]">
                  Queue a supplier or reopen a finished order to inspect the order.
                </p>
              </div>

              <Link
                href="/runs/new"
                className="inline-flex items-center justify-center rounded-[10px] bg-[color:var(--dock)] px-4 py-2.5 text-sm font-medium text-[color:var(--paper-strong)] transition hover:bg-[color:var(--dock-deep)]"
              >
                Queue run
              </Link>
            </div>

            <RunsDesk initialRuns={initialRuns} createdRunId={createdRunId ?? null} />
          </section>
        </div>

        <aside className="min-w-0 xl:pt-[3.05rem]">
          <section className="overflow-hidden rounded-[12px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)]">
            <div className="border-b border-[color:var(--line-soft)] px-4 py-4 sm:px-5">
              <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]">
                Last completed run
              </p>
              <p className="mt-2 text-sm leading-6 text-[color:var(--ink-soft)]">
                North Dock Supply set the current budget pace for the next order.
              </p>
            </div>

            <div className="divide-y divide-[color:var(--line-soft)]">
              {dashboardMetrics.map((metric) => (
                <article key={metric.label} className="px-4 py-4 sm:px-5">
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]">
                    {metric.label}
                  </p>
                  <p className="mt-2 tabular-nums text-[1.45rem] font-semibold tracking-tight text-[color:var(--ink)]">
                    {metric.value}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[color:var(--ink-soft)]">
                    {metric.note}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}

async function loadInitialRuns(
  accessToken: string | null,
  activeOrganizationId: string | null,
): Promise<RunsDeskInitialRow[]> {
  if (!hasSupabaseEnv || !accessToken) {
    return runSummaries;
  }

  try {
    const client = createSupabaseAuthenticatedServerClient(accessToken) as unknown as SupabaseRunsClient;
    const runs = await listRunsFromSupabase(client);

    return runs
      .filter((run) => !activeOrganizationId || run.orgId === activeOrganizationId)
      .map((run) => ({
        cashBudget: run.cashBudget,
        createdAt: run.createdAt,
        createdBy: run.createdBy,
        id: run.id,
        latestConstraint: run.latestConstraint,
        orgId: run.orgId,
        status: run.status,
        supplierName: run.supplierName,
      }));
  } catch {
    return runSummaries;
  }
}
