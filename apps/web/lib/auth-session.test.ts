import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  createSupabaseAuthenticatedServerClient: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("@/lib/supabase", () => ({
  createSupabaseAuthenticatedServerClient: mocks.createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv: true,
}));

import {
  getVerifiedAuthSession,
  requireVerifiedAuthSession,
} from "./auth-session";
import { authAccessTokenCookieName } from "./auth-shared";

describe("auth-session", () => {
  afterEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.cookie = `${authAccessTokenCookieName}=; Path=/; Max-Age=0; SameSite=Lax`;
  });

  it("returns null when no access-token cookie is present", async () => {
    mocks.cookies.mockResolvedValue({
      get: () => undefined,
    });

    await expect(getVerifiedAuthSession()).resolves.toBeNull();
  });

  it("redirects protected routes to sign-in when auth is missing", async () => {
    mocks.cookies.mockResolvedValue({
      get: () => undefined,
    });
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`REDIRECT:${path}`);
    });

    await expect(requireVerifiedAuthSession("/runs/new")).rejects.toThrow(
      "REDIRECT:/sign-in?next=%2Fruns%2Fnew",
    );
  });

  it("verifies the cookie token with Supabase auth", async () => {
    mocks.cookies.mockResolvedValue({
      get: (name: string) =>
        name === authAccessTokenCookieName ? { value: "token-123" } : undefined,
    });
    mocks.createSupabaseAuthenticatedServerClient.mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              email: "planner@harbor.example",
              id: "88888888-8888-8888-8888-888888888888",
            },
          },
          error: null,
        }),
      },
    });

    await expect(getVerifiedAuthSession()).resolves.toEqual({
      accessToken: "token-123",
      user: {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      },
    });
  });
});
