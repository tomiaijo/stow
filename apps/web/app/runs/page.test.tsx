import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireVerifiedAuthSession: vi.fn(),
}));

vi.mock("@/lib/auth-session", () => ({
  requireVerifiedAuthSession: mocks.requireVerifiedAuthSession,
}));

import RunsPage from "./page";

describe("RunsPage", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("requires an authenticated session", async () => {
    mocks.requireVerifiedAuthSession.mockResolvedValue(null);

    await RunsPage({
      searchParams: Promise.resolve({}),
    });

    expect(mocks.requireVerifiedAuthSession).toHaveBeenCalledWith("/runs");
  });

  it("renders blunt run-management copy instead of the generic desk language", async () => {
    mocks.requireVerifiedAuthSession.mockResolvedValue(null);

    render(
      await RunsPage({
        searchParams: Promise.resolve({}),
      }),
    );

    expect(screen.getByRole("heading", { name: "Open runs" })).toBeInTheDocument();
    expect(
      screen.getByText("Queue a supplier or reopen a finished order to inspect the order."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Queue run" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Last completed run")).toBeInTheDocument();
  });
});
