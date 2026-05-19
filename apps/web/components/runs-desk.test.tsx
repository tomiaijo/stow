import React from "react";
import { render, screen } from "@testing-library/react";

import { runSummaries } from "@/lib/demo-data";
import { queueRunPacketLocally } from "@/lib/run-persistence";
import { analyzeCsvUpload } from "@/lib/upload-flow";

import { RunsDesk } from "./runs-desk";

describe("RunsDesk", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("shows queued local runs at the top of the desk and surfaces the success banner", async () => {
    const run = queueRunPacketLocally({
      cashBudgetInput: "180",
      defaultLeadTimeDaysInput: "14",
      drafts: buildDrafts(),
      reviewPeriodDaysInput: "14",
      riskMode: "aggressive",
      supplierName: "Anchor Ridge Imports",
      targetServiceLevelInput: "95%",
    });

    render(<RunsDesk initialRuns={runSummaries} createdRunId={run.id} />);

    expect(await screen.findByText(/run queued/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Anchor Ridge Imports" })).toBeInTheDocument();
    expect(screen.getByText("Waiting to calculate")).toBeInTheDocument();
    expect(screen.getByText("Queued")).toBeInTheDocument();
  });

  it("deduplicates a run that exists both locally and in the initial Supabase rows", async () => {
    const run = queueRunPacketLocally(
      {
        cashBudgetInput: "180",
        defaultLeadTimeDaysInput: "14",
        drafts: buildDrafts(),
        reviewPeriodDaysInput: "14",
        riskMode: "aggressive",
        supplierName: "Anchor Ridge Imports",
        targetServiceLevelInput: "95%",
      },
      {
        idFactory: () => "66666666-6666-6666-6666-666666666666",
      },
    );

    render(
      <RunsDesk
        createdRunId={run.id}
        initialRuns={[
          {
            cashBudget: "EUR 180",
            createdAt: run.createdAt,
            createdBy: "ops@northridge.example",
            id: run.id,
            latestConstraint: "Worker pickup pending",
            orgId: run.orgId,
            status: "queued",
            supplierName: run.supplierName,
          },
        ]}
      />,
    );

    expect(await screen.findByText(/run queued/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Anchor Ridge Imports" })).toHaveLength(1);
  });

  it("keeps wide desk rows scrollable and allows long creator values to wrap", async () => {
    const createdBy =
      "planner-with-an-extremely-long-identifier@example.com/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    render(
      <RunsDesk
        initialRuns={[
          {
            cashBudget: "EUR 180",
            createdAt: "2026-04-12T08:00:00.000Z",
            createdBy,
            id: "66666666-6666-6666-6666-666666666666",
            latestConstraint: "Cash budget",
            orgId: "00000000-0000-0000-0000-000000000001",
            status: "completed",
            supplierName: "North Dock Supply",
          },
        ]}
      />,
    );

    const table = await screen.findByRole("table");

    expect(table.closest("div.overflow-x-auto")).not.toBeNull();
    expect(table).toHaveClass("min-w-[720px]");
    expect(screen.getByText(createdBy).closest("td")).toHaveClass("break-normal");
    expect(screen.getByText(createdBy).closest("td")).toHaveClass("[overflow-wrap:anywhere]");
  });

  it("renders the desk as a divider-led table surface instead of a rounded card", async () => {
    render(<RunsDesk initialRuns={runSummaries} />);

    expect(await screen.findByTestId("runs-table-shell")).not.toHaveClass("-mx-4");
    expect(screen.getByTestId("runs-table-shell")).toHaveClass("overflow-x-auto");
    expect(screen.getByTestId("runs-table-shell")).not.toHaveClass("rounded-[12px]");
    expect(screen.getByRole("columnheader", { name: "Limiter" })).toBeInTheDocument();
  });

  it("shows an empty-workspace message when there are no runs to list", async () => {
    render(<RunsDesk initialRuns={[]} />);

    expect(await screen.findByText("No runs yet.")).toBeInTheDocument();
    expect(
      screen.getByText("Queue a supplier to create the first order run for this workspace."),
    ).toBeInTheDocument();
  });
});

function buildDrafts() {
  return {
    inbound: {
      analysis: analyzeCsvUpload("inbound", "sku,qty,eta_date\nROPE-01,6,2026-04-10"),
      content: "sku,qty,eta_date\nROPE-01,6,2026-04-10",
      fileName: "inbound.csv",
    },
    inventory: {
      analysis: analyzeCsvUpload("inventory", "sku,on_hand\nROPE-01,12"),
      content: "sku,on_hand\nROPE-01,12",
      fileName: "inventory.csv",
    },
    item_master: {
      analysis: analyzeCsvUpload(
        "item_master",
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,Anchor Ridge Imports,5,6,12,10",
      ),
      content:
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,Anchor Ridge Imports,5,6,12,10",
      fileName: "item_master.csv",
    },
    sales: {
      analysis: analyzeCsvUpload("sales", "sku,date,units_sold\nROPE-01,2026-04-01,4"),
      content: "sku,date,units_sold\nROPE-01,2026-04-01,4",
      fileName: "sales.csv",
    },
  };
}
