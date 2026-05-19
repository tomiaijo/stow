import React from "react";
import { render, screen } from "@testing-library/react";

import { AppShell } from "./app-shell";

describe("AppShell", () => {
  it("allows the main content column to shrink so nested tables can scroll instead of overflowing", () => {
    const { container } = render(
      <AppShell active="runs">
        <div>Desk content</div>
      </AppShell>,
    );

    expect(container.querySelector("main")).toHaveClass("min-w-0");
  });

  it("renders a flatter workspace shell with a divided sidebar instead of a framed card", () => {
    render(
      <AppShell active="runs">
        <div>Desk content</div>
      </AppShell>,
    );

    expect(document.querySelector('[data-testid="workspace-shell"]')).toHaveClass("isolate");
    expect(document.querySelector('[data-testid="workspace-shell"]')).toHaveClass("lg:border");
    expect(document.querySelector('[data-testid="workspace-shell"]')).not.toHaveClass(
      "rounded-[16px]",
    );
    expect(document.querySelector('[data-testid="workspace-sidebar"]')).toHaveClass(
      "bg-[color:var(--rail)]",
    );
    expect(document.querySelector('[data-testid="workspace-sidebar"]')).toHaveClass("hidden");
    expect(document.querySelector('[data-testid="workspace-main"]')).toHaveClass(
      "bg-[color:var(--paper)]",
    );
    expect(screen.getByTestId("workspace-mobile-nav")).toBeInTheDocument();
  });

  it("does not expose demo-only result links in the main navigation", () => {
    render(
      <AppShell active="runs">
        <div>Desk content</div>
      </AppShell>,
    );

    expect(screen.queryByRole("link", { name: /result sample/i })).not.toBeInTheDocument();
  });
});
