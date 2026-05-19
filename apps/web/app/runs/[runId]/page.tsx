import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { ConstraintStrip } from "@/components/constraint-strip";
import { RunPageContent } from "@/components/run-page-content";
import { requireVerifiedAuthSession } from "@/lib/auth-session";
import {
  createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";
import { getRunDetailFromSupabase, type SupabaseRunsClient } from "@/lib/supabase-runs";

export const metadata: Metadata = {
  title: "Results",
};

export const dynamic = "force-dynamic";

export default async function RunResultsPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  const authSession = await requireVerifiedAuthSession(`/runs/${runId}`);
  const initialRunDetail = await loadInitialRunDetail(runId, authSession?.accessToken ?? null);

  return (
    <AppShell active="results">
      <ConstraintStrip
        label={runId.slice(0, 8)}
        value={initialRunDetail?.summary?.bindingConstraint ?? "Run detail"}
        detail={
          initialRunDetail
            ? `${initialRunDetail.summary?.bindingConstraint ?? "The decision frame"} shaped this buy. Review what made the cut, what was skipped, and why.`
            : "Review the files, settings, and decision behind this supplier buy."
        }
      />

      <section className="rounded-[18px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] p-4 sm:p-5 lg:p-6">
        <RunPageContent initialRunDetail={initialRunDetail} runId={runId} />
      </section>
    </AppShell>
  );
}

async function loadInitialRunDetail(runId: string, accessToken: string | null) {
  if (!hasSupabaseEnv || !accessToken) {
    return null;
  }

  try {
    return await getRunDetailFromSupabase(
      runId,
      createSupabaseAuthenticatedServerClient(accessToken) as unknown as SupabaseRunsClient,
    );
  } catch {
    return null;
  }
}
