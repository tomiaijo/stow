import React from "react";
import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("@/components/magic-link-form", () => ({
  MagicLinkForm: () => <div data-testid="magic-link-form" />,
}));

import SignInPage from "./page";

describe("SignInPage", () => {
  it("renders the shared auth workspace shell and sign-in panel", async () => {
    render(await SignInPage({ searchParams: Promise.resolve({ next: "/runs" }) }));

    expect(screen.getByTestId("auth-shell")).toHaveClass(
      "lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]",
    );
    expect(screen.getByTestId("auth-context-rail")).toHaveClass("hidden");
    expect(screen.getByTestId("auth-context-rail")).toHaveClass("lg:block");
    expect(screen.getByTestId("auth-context-rail")).toHaveClass("lg:border-r");
    expect(screen.getByTestId("auth-main-panel")).toHaveClass("bg-[color:var(--panel-strong)]");
    expect(screen.getByTestId("magic-link-form")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in with your work email." })).toBeInTheDocument();
  });
});
