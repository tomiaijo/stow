import { NextResponse } from "next/server";

import { getVerifiedAuthSession } from "@/lib/auth-session";
import { buildRunExportCsv } from "@/lib/run-export";
import {
  createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";
import { getRunDetailFromSupabase, type SupabaseRunsClient } from "@/lib/supabase-runs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  if (!hasSupabaseEnv) {
    return NextResponse.json(
      { error: "Supabase server environment variables are not configured." },
      { status: 503 },
    );
  }

  const authSession = await getVerifiedAuthSession();
  if (!authSession) {
    return NextResponse.json({ error: "Sign in to export run results." }, { status: 401 });
  }

  const { runId } = await params;

  try {
    const run = await getRunDetailFromSupabase(
      runId,
      createSupabaseAuthenticatedServerClient(
        authSession.accessToken,
      ) as unknown as SupabaseRunsClient,
    );

    if (!run) {
      return NextResponse.json({ error: "Run not found." }, { status: 404 });
    }

    if (run.status !== "completed") {
      return NextResponse.json(
        { error: "Run results are not ready for export yet." },
        { status: 409 },
      );
    }

    return new NextResponse(buildRunExportCsv(run), {
      headers: {
        "Content-Disposition": `attachment; filename="stow-run-${runId.slice(0, 8)}.csv"`,
        "Content-Type": "text/csv; charset=utf-8",
      },
      status: 200,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to export run results.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
