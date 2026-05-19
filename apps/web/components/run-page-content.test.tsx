import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { queueRunPacketLocally } from "@/lib/run-persistence";
import type { SupabaseRunDetail } from "@/lib/supabase-runs";
import { analyzeCsvUpload } from "@/lib/upload-flow";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh,
  }),
}));

import { RunPageContent } from "./run-page-content";

describe("RunPageContent", () => {
  beforeEach(() => {
    refresh.mockReset();
    window.localStorage.clear();
    vi.useRealTimers();
  });

  it("renders a queued-state detail view for locally persisted runs", async () => {
    const run = queueRunPacketLocally({
      cashBudgetInput: "180",
      defaultLeadTimeDaysInput: "14",
      drafts: buildDrafts(),
      reviewPeriodDaysInput: "14",
      riskMode: "aggressive",
      supplierName: "Anchor Ridge Imports",
      targetServiceLevelInput: "95%",
    });

    render(<RunPageContent runId={run.id} />);

    expect(
      await screen.findByRole("heading", { name: "Waiting to calculate" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Inputs ready to use")).toBeInTheDocument();
    expect(screen.getByText("Anchor Ridge Imports")).toBeInTheDocument();
    expect(screen.getAllByText("95%").length).toBeGreaterThan(0);
  });

  it("renders a completed Supabase-backed run detail when the server already loaded it", async () => {
    const { container } = render(
      <RunPageContent
        initialRunDetail={buildSupabaseRunDetail()}
        runId="22222222-2222-2222-2222-222222222222"
      />,
    );

    expect(await screen.findByText("EUR 160")).toBeInTheDocument();
    expect(screen.getAllByText("Budget").length).toBeGreaterThan(0);
    expect(screen.getByText("ALP-ROPE-01")).toBeInTheDocument();
    expect(screen.getAllByText("North Dock Supply").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /download csv/i })).toHaveAttribute(
      "href",
      "/api/runs/22222222-2222-2222-2222-222222222222/export",
    );
    expect(screen.getByText("Unit cost")).toBeInTheDocument();
    expect(screen.getByText("Current cover")).toBeInTheDocument();
    expect(screen.getByText("No-order stockout")).toBeInTheDocument();
    expect(screen.getByText("Selected forecast model")).toBeInTheDocument();
    expect(screen.getByText("croston")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /inspect cit-kit-03/i }));

    expect(screen.getByText("moving_average")).toBeInTheDocument();
    expect(screen.getByText("4 units inbound before the horizon.")).toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveClass("min-w-[960px]");
    expect(container.querySelector("div.overflow-x-auto")).not.toBeNull();
  });

  it("renders completed runs with a flatter summary rail and a divider side panel", async () => {
    render(
      <RunPageContent
        initialRunDetail={buildSupabaseRunDetail()}
        runId="22222222-2222-2222-2222-222222222222"
      />,
    );

    expect(await screen.findByTestId("run-summary-rail")).toHaveClass("border-y");
    expect(screen.getByTestId("run-summary-rail")).toHaveClass("grid-cols-2");
    expect(screen.getByTestId("run-summary-rail")).toHaveClass("lg:grid-cols-5");
    expect(screen.getByTestId("run-header-shell")).not.toHaveClass("rounded-[12px]");
    expect(screen.getByTestId("run-detail-rail")).toHaveClass("xl:border-l");
  });

  it("refreshes the server detail while a Supabase run is queued or processing", async () => {
    vi.useFakeTimers();
    render(
      <RunPageContent
        initialRunDetail={{
          ...buildSupabaseRunDetail(),
          recommendations: [],
          status: "queued",
          summary: null,
        }}
        runId="22222222-2222-2222-2222-222222222222"
      />,
    );

    expect(screen.getByRole("heading", { name: "Waiting to calculate" })).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows a missing-run state instead of demo recommendations for unknown ids", async () => {
    render(<RunPageContent runId="missing-run" />);

    expect(await screen.findByRole("heading", { name: "Run not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to runs/i })).toHaveAttribute("href", "/runs");
    expect(screen.queryByText("Demo run")).not.toBeInTheDocument();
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

function buildSupabaseRunDetail(): SupabaseRunDetail {
  return {
    cashBudget: 180,
    createdAt: "2026-04-10T08:00:00.000Z",
    errorMessage: null,
    id: "22222222-2222-2222-2222-222222222222",
    orgId: "00000000-0000-0000-0000-000000000001",
    recommendations: [
      {
        bindingReason: "Cash budget keeps the recommendation focused on the highest-value units.",
        counterfactual:
          "With no order, projected stockout in 3 days. Ordering 18 units protects an estimated EUR 144.00 margin while using EUR 90.00 of cash.",
        currentCoverDays: "1.8d",
        currentStock: 12,
        expectedMarginProtected: "EUR 144.00",
        forecastDemandOverProtectionWindow: "22.4 units",
        holdingPenalty: "EUR 0.00",
        inboundBeforeHorizon: 6,
        projectedCoverAfterOrder: "9.2d",
        projectedStockoutDateIfNoOrder: "2026-04-13",
        reason: "Cash budget keeps the recommendation focused on the highest-value units.",
        recommendedQty: 18,
        recentSalesSummary: "9 units sold across the latest 2 recorded days (4.5 per day).",
        selectedForecastModel: "croston",
        sku: "ALP-ROPE-01",
        spend: "EUR 90.00",
        stockoutRisk: "92%",
        unitCost: "EUR 5.00",
      },
      {
        bindingReason: "MOQ and case pack set the first feasible order quantity.",
        counterfactual:
          "With no order, projected stockout in 2 days. Ordering 20 units protects an estimated EUR 80.00 margin while using EUR 70.00 of cash.",
        currentCoverDays: "1.7d",
        currentStock: 8,
        expectedMarginProtected: "EUR 80.00",
        forecastDemandOverProtectionWindow: "18.2 units",
        holdingPenalty: "EUR 0.00",
        inboundBeforeHorizon: 4,
        projectedCoverAfterOrder: "4.4d",
        projectedStockoutDateIfNoOrder: "2026-04-12",
        reason: "MOQ and case pack set the first feasible order quantity.",
        recommendedQty: 20,
        recentSalesSummary: "3 units sold across the latest 1 recorded day (3.0 per day).",
        selectedForecastModel: "moving_average",
        sku: "CIT-KIT-03",
        spend: "EUR 70.00",
        stockoutRisk: "88%",
        unitCost: "EUR 3.50",
      },
    ],
    reviewPeriodDays: 14,
    riskMode: "aggressive",
    source: "supabase",
    status: "completed",
    supplierName: "North Dock Supply",
    summary: {
      bindingConstraint: "Cash budget",
      expectedStockoutsAvoided: "2",
      projectedMarginProtected: "EUR 224",
      skuCount: "2",
      totalSpendUsed: "EUR 160",
    },
    targetServiceLevel: 0.95,
    uploads: [
      {
        kind: "sales",
        originalFilename: "sales.csv",
        rowCount: 84,
        storagePath:
          "00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/sales.csv",
      },
      {
        kind: "inventory",
        originalFilename: "inventory.csv",
        rowCount: 4,
        storagePath:
          "00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/inventory.csv",
      },
    ],
  };
}
