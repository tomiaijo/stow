import { afterEach, describe, expect, it, vi } from "vitest";

import type { SupabaseRunDetail } from "@/lib/supabase-runs";

const mocks = vi.hoisted(() => ({
  buildRunExportCsv: vi.fn(),
  createSupabaseAuthenticatedServerClient: vi.fn(),
  getVerifiedAuthSession: vi.fn(),
  getRunDetailFromSupabase: vi.fn(),
}));

vi.mock("@/lib/auth-session", () => ({
  getVerifiedAuthSession: mocks.getVerifiedAuthSession,
}));

vi.mock("@/lib/supabase", () => ({
  createSupabaseAuthenticatedServerClient: mocks.createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv: true,
}));

vi.mock("@/lib/supabase-runs", () => ({
  getRunDetailFromSupabase: mocks.getRunDetailFromSupabase,
}));

vi.mock("@/lib/run-export", () => ({
  buildRunExportCsv: mocks.buildRunExportCsv,
}));

import { GET } from "./route";

describe("GET /api/runs/[runId]/export", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when no authenticated session is present", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue(null);

    const response = await GET(new Request("http://localhost/api/runs/id/export"), {
      params: Promise.resolve({ runId: "22222222-2222-2222-2222-222222222222" }),
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Sign in to export run results.",
    });
  });

  it("returns a CSV attachment for a completed run", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      },
    });
    mocks.createSupabaseAuthenticatedServerClient.mockReturnValue({ mock: true });
    mocks.getRunDetailFromSupabase.mockResolvedValue(buildRunDetail());
    mocks.buildRunExportCsv.mockReturnValue("sku,recommended_qty\nALP-ROPE-01,18");

    const response = await GET(new Request("http://localhost/api/runs/id/export"), {
      params: Promise.resolve({ runId: "22222222-2222-2222-2222-222222222222" }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toContain(
      'attachment; filename="stow-run-22222222.csv"',
    );
    expect(await response.text()).toBe("sku,recommended_qty\nALP-ROPE-01,18");
    expect(mocks.getRunDetailFromSupabase).toHaveBeenCalledWith(
      "22222222-2222-2222-2222-222222222222",
      { mock: true },
    );
  });

  it("returns 404 when the run does not exist", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      },
    });
    mocks.createSupabaseAuthenticatedServerClient.mockReturnValue({ mock: true });
    mocks.getRunDetailFromSupabase.mockResolvedValue(null);

    const response = await GET(new Request("http://localhost/api/runs/id/export"), {
      params: Promise.resolve({ runId: "missing-run-id" }),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Run not found." });
  });
});

function buildRunDetail(): SupabaseRunDetail {
  return {
    cashBudget: 180,
    createdAt: "2026-04-10T08:00:00.000Z",
    errorMessage: null,
    id: "22222222-2222-2222-2222-222222222222",
    orgId: "00000000-0000-0000-0000-000000000001",
    recommendations: [],
    reviewPeriodDays: 14,
    riskMode: "aggressive",
    source: "supabase",
    status: "completed",
    supplierName: "North Dock Supply",
    summary: {
      bindingConstraint: "Cash budget",
      expectedStockoutsAvoided: "2",
      projectedMarginProtected: "EUR 224",
      skuCount: "2",
      totalSpendUsed: "EUR 160",
    },
    targetServiceLevel: 0.95,
    uploads: [],
  };
}
