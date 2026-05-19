import React from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireVerifiedAuthSession: vi.fn(),
}));

vi.mock("@/components/organization-setup-form", () => ({
  OrganizationSetupForm: () => <div data-testid="organization-setup-form" />,
}));

vi.mock("@/lib/auth-session", () => ({
  requireVerifiedAuthSession: mocks.requireVerifiedAuthSession,
}));

import SetupPage from "./page";

describe("SetupPage", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("requires an authenticated session", async () => {
    mocks.requireVerifiedAuthSession.mockResolvedValue(null);

    await SetupPage();

    expect(mocks.requireVerifiedAuthSession).toHaveBeenCalledWith("/setup");
  });

  it("renders the shared auth workspace shell instead of the legacy hero cards", async () => {
    mocks.requireVerifiedAuthSession.mockResolvedValue(null);

    render(await SetupPage());

    expect(screen.getByTestId("auth-shell")).toHaveClass("lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]");
    expect(screen.getByTestId("auth-context-rail")).toHaveClass("hidden");
    expect(screen.getByTestId("auth-context-rail")).toHaveClass("lg:block");
    expect(screen.getByTestId("auth-context-rail")).toHaveClass("lg:border-r");
    expect(screen.getByTestId("auth-main-panel")).toHaveClass("bg-[color:var(--panel-strong)]");
    expect(screen.getByTestId("organization-setup-form")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Create the workspace." })).toBeInTheDocument();
  });
});
