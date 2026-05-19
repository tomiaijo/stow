import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import { readOrganizationContext } from "@/lib/organization-context";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push,
  }),
}));

import { OrganizationSetupForm } from "./organization-setup-form";

describe("OrganizationSetupForm", () => {
  beforeEach(() => {
    push.mockReset();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("leaves Supabase workspaces to the server session lookup and redirects to runs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            mode: "supabase",
            orgId: "99999999-9999-9999-9999-999999999999",
            orgName: "Harbor Supply Co",
            userEmail: "planner@harbor.example",
            userId: "88888888-8888-8888-8888-888888888888",
          }),
          {
            headers: {
              "Content-Type": "application/json",
            },
            status: 200,
          },
        ),
      ),
    );

    render(<OrganizationSetupForm />);

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Harbor Supply Co" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));

    expect(
      await screen.findByText(/Harbor Supply Co is ready\. You can queue the first run now\./i),
    ).toBeInTheDocument();
    expect(readOrganizationContext(window.localStorage)).toBeNull();
    expect(push).toHaveBeenCalledWith("/runs");
  });

  it("persists local practice workspaces in browser storage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            mode: "local",
            orgId: "99999999-9999-9999-9999-999999999999",
            orgName: "Harbor Supply Co",
            userEmail: "planner@harbor.example",
            userId: "88888888-8888-8888-8888-888888888888",
          }),
          {
            headers: {
              "Content-Type": "application/json",
            },
            status: 200,
          },
        ),
      ),
    );

    render(<OrganizationSetupForm />);

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Harbor Supply Co" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));

    expect(
      await screen.findByText(/Harbor Supply Co is ready in this browser/i),
    ).toBeInTheDocument();
    expect(readOrganizationContext(window.localStorage)).toEqual({
      orgId: "99999999-9999-9999-9999-999999999999",
      orgName: "Harbor Supply Co",
      userEmail: "planner@harbor.example",
      userId: "88888888-8888-8888-8888-888888888888",
    });
  });

  it("uses mobile-safe control sizing and full-width submission", () => {
    render(<OrganizationSetupForm />);

    expect(screen.getByLabelText("Organization name")).toHaveClass("text-base");
    expect(screen.getByLabelText("Organization name")).toHaveClass("sm:text-sm");
    expect(screen.getByRole("button", { name: "Create workspace" })).toHaveClass("w-full");
    expect(screen.getByRole("button", { name: "Create workspace" })).toHaveClass("sm:w-auto");
  });
});
