import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireVerifiedAuthSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

vi.mock("@/lib/auth-session", () => ({
  requireVerifiedAuthSession: mocks.requireVerifiedAuthSession,
}));

import NewRunPage from "./page";

describe("NewRunPage", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("requires an authenticated session", async () => {
    mocks.requireVerifiedAuthSession.mockResolvedValue(null);

    await NewRunPage();

    expect(mocks.requireVerifiedAuthSession).toHaveBeenCalledWith("/runs/new");
  });

  it("renders concrete queueing copy instead of generic review language", async () => {
    mocks.requireVerifiedAuthSession.mockResolvedValue(null);

    render(await NewRunPage());

    expect(screen.getByRole("heading", { name: "Queue a supplier run" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add sales, inventory, and item master from one workbook or separate exports. Inbound is optional and defaults to zero open orders.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Source data" })).toBeInTheDocument();
    expect(screen.queryByText("Need before queueing")).not.toBeInTheDocument();
  });
});
