import { buildRunExportCsv } from "./run-export";
import type { SupabaseRunDetail } from "./supabase-runs";

describe("buildRunExportCsv", () => {
  it("serializes the completed recommendations into a downloadable CSV", () => {
    const csv = buildRunExportCsv(buildCompletedRunDetail());

    expect(csv).toContain(
      "sku,recommended_qty,unit_cost,spend,current_cover_days,projected_cover_days_after_order,projected_stockout_date_if_no_order,stockout_risk,reason",
    );
    expect(csv).toContain(
      "ALP-ROPE-01,18,EUR 5.00,EUR 90.00,1.8d,9.2d,2026-04-13,92%,Cash budget keeps the recommendation focused on the highest-value units.",
    );
  });
});

function buildCompletedRunDetail(): SupabaseRunDetail {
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
      skuCount: "1",
      totalSpendUsed: "EUR 90",
    },
    targetServiceLevel: 0.95,
    uploads: [],
  };
}
