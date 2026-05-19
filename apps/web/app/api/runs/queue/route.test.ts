import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getActiveOrganizationContext: vi.fn(),
  createSupabaseAuthenticatedServerClient: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  getVerifiedAuthSession: vi.fn(),
  queueRunPacketInSupabase: vi.fn(),
}));

vi.mock("@/lib/active-organization", () => ({
  getActiveOrganizationContext: mocks.getActiveOrganizationContext,
}));

vi.mock("@/lib/auth-session", () => ({
  getVerifiedAuthSession: mocks.getVerifiedAuthSession,
}));

vi.mock("@/lib/supabase", () => ({
  createSupabaseAuthenticatedServerClient: mocks.createSupabaseAuthenticatedServerClient,
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  hasSupabaseEnv: true,
}));

vi.mock("@/lib/supabase-run-queue", () => ({
  queueRunPacketInSupabase: mocks.queueRunPacketInSupabase,
}));

import { POST } from "./route";

describe("POST /api/runs/queue", () => {
  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it("returns 401 when no authenticated session is present", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/runs/queue", {
        body: JSON.stringify({
          cashBudget: 180,
          createdAt: "2026-04-10T08:00:00.000Z",
          createdByEmail: "planner@example.com",
          createdByUserId: "22222222-2222-2222-2222-222222222222",
          defaultLeadTimeDays: 14,
          id: "11111111-1111-1111-1111-111111111111",
          orgId: "33333333-3333-3333-3333-333333333333",
          reviewPeriodDays: 14,
          riskMode: "aggressive",
          status: "queued",
          supplierName: "North Dock Supply",
          targetServiceLevel: 0.95,
          uploads: [],
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Sign in to queue a run.",
    });
  });

  it("overrides spoofed creator fields with the verified session identity", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      },
    });
    mocks.createSupabaseAuthenticatedServerClient.mockReturnValue({ mock: true });
    mocks.getActiveOrganizationContext.mockResolvedValue({
      orgId: "99999999-9999-9999-9999-999999999999",
      orgName: "Harbor Supply Co",
      userEmail: "planner@harbor.example",
      userId: "88888888-8888-8888-8888-888888888888",
    });
    mocks.queueRunPacketInSupabase.mockResolvedValue(undefined);

    const response = await POST(
      new Request("http://localhost/api/runs/queue", {
        body: JSON.stringify({
          cashBudget: 180,
          createdAt: "2026-04-10T08:00:00.000Z",
          createdByEmail: "spoofed@example.com",
          createdByUserId: "22222222-2222-2222-2222-222222222222",
          defaultLeadTimeDays: 14,
          id: "11111111-1111-1111-1111-111111111111",
          orgId: "33333333-3333-3333-3333-333333333333",
          reviewPeriodDays: 14,
          riskMode: "aggressive",
          status: "queued",
          supplierName: "North Dock Supply",
          targetServiceLevel: 0.95,
          uploads: [
            {
              columnMapping: {},
              kind: "sales",
              originalFilename: "sales.csv",
              rawContent: "sku,date,units_sold\nALP-1,2026-04-01,3",
              rowCount: 1,
              storagePath:
                "33333333-3333-3333-3333-333333333333/11111111-1111-1111-1111-111111111111/sales.csv",
              validationSummary: {
                delimiter: ",",
                headers: ["sku", "date", "units_sold"],
                isReady: true,
                missingRequiredColumns: [],
              },
            },
          ],
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.queueRunPacketInSupabase).toHaveBeenCalledWith(
      expect.objectContaining({
        createdByEmail: "planner@harbor.example",
        createdByUserId: "88888888-8888-8888-8888-888888888888",
        orgId: "99999999-9999-9999-9999-999999999999",
        uploads: [
          expect.objectContaining({
            storagePath:
              "99999999-9999-9999-9999-999999999999/11111111-1111-1111-1111-111111111111/sales.csv",
          }),
        ],
      }),
      { mock: true },
    );
  });

  it("allows the local smoke helper to queue with the configured service role key", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "server-secret";
    mocks.getVerifiedAuthSession.mockResolvedValue(null);
    mocks.createSupabaseServerClient.mockReturnValue({ service: true });
    mocks.queueRunPacketInSupabase.mockResolvedValue(undefined);

    const response = await POST(
      new Request("http://localhost/api/runs/queue", {
        body: JSON.stringify({
          cashBudget: 180,
          createdAt: "2026-04-10T08:00:00.000Z",
          createdByEmail: "ops@northridge.example",
          createdByUserId: "11111111-1111-1111-1111-111111111111",
          defaultLeadTimeDays: 14,
          id: "22222222-2222-2222-2222-222222222222",
          orgId: "00000000-0000-0000-0000-000000000001",
          reviewPeriodDays: 14,
          riskMode: "aggressive",
          status: "queued",
          supplierName: "North Dock Supply",
          targetServiceLevel: 0.95,
          uploads: [
            {
              columnMapping: {},
              kind: "sales",
              originalFilename: "sales.csv",
              rawContent: "sku,date,units_sold\nALP-1,2026-04-01,3",
              rowCount: 1,
              storagePath:
                "00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/sales.csv",
              validationSummary: {
                delimiter: ",",
                headers: ["sku", "date", "units_sold"],
                isReady: true,
                missingRequiredColumns: [],
              },
            },
          ],
        }),
        headers: {
          Authorization: "Bearer server-secret",
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.getVerifiedAuthSession).not.toHaveBeenCalled();
    expect(mocks.queueRunPacketInSupabase).toHaveBeenCalledWith(
      expect.objectContaining({
        createdByEmail: "ops@northridge.example",
        createdByUserId: "11111111-1111-1111-1111-111111111111",
        orgId: "00000000-0000-0000-0000-000000000001",
        uploads: [
          expect.objectContaining({
            storagePath:
              "00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/sales.csv",
          }),
        ],
      }),
      { service: true },
    );
  });

  it("returns 400 when the signed-in user has no active organization", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      },
    });
    mocks.createSupabaseAuthenticatedServerClient.mockReturnValue({ mock: true });
    mocks.getActiveOrganizationContext.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/runs/queue", {
        body: JSON.stringify({
          cashBudget: 180,
          createdAt: "2026-04-10T08:00:00.000Z",
          createdByEmail: "spoofed@example.com",
          createdByUserId: "22222222-2222-2222-2222-222222222222",
          defaultLeadTimeDays: 14,
          id: "11111111-1111-1111-1111-111111111111",
          orgId: "33333333-3333-3333-3333-333333333333",
          reviewPeriodDays: 14,
          riskMode: "aggressive",
          status: "queued",
          supplierName: "North Dock Supply",
          targetServiceLevel: 0.95,
          uploads: [],
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Create a workspace before queueing a run.",
    });
    expect(mocks.queueRunPacketInSupabase).not.toHaveBeenCalled();
  });
});
