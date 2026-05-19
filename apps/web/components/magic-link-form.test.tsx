import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  signInWithOtp: vi.fn(),
  syncBrowserSessionArtifacts: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
  }),
}));

vi.mock("@/lib/auth-shared", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth-shared")>("@/lib/auth-shared");

  return {
    ...actual,
    syncBrowserSessionArtifacts: mocks.syncBrowserSessionArtifacts,
  };
});

vi.mock("@/lib/supabase", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      signInWithOtp: mocks.signInWithOtp,
      verifyOtp: mocks.verifyOtp,
    },
  }),
  hasSupabaseEnv: true,
}));

import { MagicLinkForm } from "./magic-link-form";

describe("MagicLinkForm", () => {
  beforeEach(() => {
    mocks.replace.mockReset();
    mocks.syncBrowserSessionArtifacts.mockReset();
    mocks.signInWithOtp.mockReset();
    mocks.verifyOtp.mockReset();
  });

  it("uses the canonical app URL when sending the magic link", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3100/";
    mocks.signInWithOtp.mockResolvedValue({ error: null });

    render(<MagicLinkForm nextPath="/setup" />);

    fireEvent.change(screen.getByLabelText("Work email"), {
      target: { value: "planner@harbor.example" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send sign-in email" }));

    await waitFor(() => {
      expect(mocks.signInWithOtp).toHaveBeenCalledWith({
        email: "planner@harbor.example",
        options: {
          emailRedirectTo: "http://localhost:3100/auth/callback?next=%2Fsetup",
        },
      });
    });
  });

  it("lets the user verify the emailed code directly in the app", async () => {
    mocks.verifyOtp.mockResolvedValue({
      data: {
        session: {
          access_token: "token-123",
          user: {
            id: "88888888-8888-8888-8888-888888888888",
          },
        },
      },
      error: null,
    });

    render(<MagicLinkForm nextPath="/runs" />);

    fireEvent.change(screen.getByLabelText("Work email"), {
      target: { value: "planner@harbor.example" },
    });
    fireEvent.change(screen.getByLabelText("Email code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Use code" }));

    await waitFor(() => {
      expect(mocks.verifyOtp).toHaveBeenCalledWith({
        email: "planner@harbor.example",
        token: "123456",
        type: "email",
      });
    });
    expect(mocks.syncBrowserSessionArtifacts).toHaveBeenCalledWith(
      expect.objectContaining({
        access_token: "token-123",
      }),
    );
    expect(mocks.replace).toHaveBeenCalledWith("/runs");
  });

  it("uses mobile-safe control sizing and full-width actions", () => {
    render(<MagicLinkForm nextPath="/runs" />);

    expect(screen.getByLabelText("Work email")).toHaveClass("text-base");
    expect(screen.getByLabelText("Work email")).toHaveClass("sm:text-sm");
    expect(screen.getByLabelText("Email code")).toHaveClass("text-base");
    expect(screen.getByLabelText("Email code")).toHaveClass("sm:text-sm");
    expect(screen.getByRole("button", { name: "Send sign-in email" })).toHaveClass("w-full");
    expect(screen.getByRole("button", { name: "Send sign-in email" })).toHaveClass("sm:w-auto");
    expect(screen.getByRole("button", { name: "Use code" })).toHaveClass("w-full");
    expect(screen.getByRole("button", { name: "Use code" })).toHaveClass("sm:w-auto");
  });
});
