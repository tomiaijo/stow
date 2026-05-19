import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseAuthenticatedServerClient: vi.fn(),
  getVerifiedAuthSession: vi.fn(),
}));

vi.mock("@/lib/auth-session", () => ({
  getVerifiedAuthSession: mocks.getVerifiedAuthSession,
}));

vi.mock("@/lib/supabase", () => ({
  createSupabaseAuthenticatedServerClient: mocks.createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv: true,
}));

import { POST } from "./route";

describe("POST /api/organizations", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when no authenticated session is present", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/organizations", {
        body: JSON.stringify({ name: "Manual QA Org" }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Sign in to create an organization.",
    });
  });

  it("uses the verified session identity for the owner membership", async () => {
    const recorder = createRecorder();
    vi.spyOn(crypto, "randomUUID").mockReturnValue("99999999-9999-9999-9999-999999999999");
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      },
    });
    mocks.createSupabaseAuthenticatedServerClient.mockReturnValue(recorder);

    const response = await POST(
      new Request("http://localhost/api/organizations", {
        body: JSON.stringify({
          name: "Manual QA Org",
          userEmail: "spoofed@example.com",
          userId: "11111111-1111-1111-1111-111111111111",
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      mode: "supabase",
      orgId: "99999999-9999-9999-9999-999999999999",
      orgName: "Manual QA Org",
      userEmail: "planner@harbor.example",
      userId: "88888888-8888-8888-8888-888888888888",
    });
    expect(recorder.organizationInsert).toEqual({
      id: "99999999-9999-9999-9999-999999999999",
      name: "Manual QA Org",
    });
    expect(recorder.membershipInsert).toEqual({
      org_id: "99999999-9999-9999-9999-999999999999",
      role: "owner",
      user_id: "88888888-8888-8888-8888-888888888888",
    });
  });
});

function createRecorder() {
  let organizationInsert: Record<string, unknown> | null = null;
  let membershipInsert: Record<string, unknown> | null = null;

  return {
    from(table: "organizations" | "organization_members") {
      if (table === "organizations") {
        return {
          insert: async (values: Record<string, unknown>) => {
            organizationInsert = values;
            return {
              data: null,
              error: null,
            };
          },
        };
      }

      return {
        insert: async (values: Record<string, unknown>) => {
          membershipInsert = values;
          return {
            data: null,
            error: null,
          };
        },
      };
    },
    get organizationInsert() {
      return organizationInsert;
    },
    get membershipInsert() {
      return membershipInsert;
    },
  };
}
