import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(() => ({
    auth: {},
  })),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
}));

describe("supabase clients", () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    mocks.createClient.mockClear();
  });

  it("reuses one Supabase browser client for the current browser runtime", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:56321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");

    const { createSupabaseBrowserClient } = await import("./supabase");

    const firstClient = createSupabaseBrowserClient();
    const secondClient = createSupabaseBrowserClient();

    expect(secondClient).toBe(firstClient);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
  });
});
