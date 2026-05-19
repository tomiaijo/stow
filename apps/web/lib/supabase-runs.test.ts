import { defaultOrganizationId, defaultUserEmail, defaultUserId } from "./run-persistence";
import {
  getRunDetailFromSupabase,
  listRunsFromSupabase,
  type SupabaseRunsClient,
} from "./supabase-runs";

describe("listRunsFromSupabase", () => {
  it("maps Supabase rows into desk rows with readable constraints", async () => {
    const rows = await listRunsFromSupabase(
      createClient({
        listRows: [
          {
            cash_budget: 180,
            created_at: "2026-04-10T08:00:00.000Z",
            created_by: defaultUserId,
            error_message: null,
            id: "22222222-2222-2222-2222-222222222222",
            org_id: defaultOrganizationId,
            recommendations: [
              {
                binding_reason:
                  "Cash budget keeps the recommendation focused on the highest-value units.",
                objective_value: 144,
              },
            ],
            status: "completed",
            supplier_name: "North Dock Supply",
          },
          {
            cash_budget: 240,
            created_at: "2026-04-10T09:00:00.000Z",
            created_by: defaultUserId,
            error_message: "Missing lead time_days column in item master upload.",
            id: "33333333-3333-3333-3333-333333333333",
            org_id: defaultOrganizationId,
            recommendations: [],
            status: "failed",
            supplier_name: "Harbor Side Outlet",
          },
        ],
      }),
    );

    expect(rows).toEqual([
      expect.objectContaining({
        cashBudget: "EUR 240",
        createdBy: defaultUserEmail,
        id: "33333333-3333-3333-3333-333333333333",
        latestConstraint: "Missing lead time_days column in item master upload.",
        status: "failed",
      }),
      expect.objectContaining({
        cashBudget: "EUR 180",
        createdBy: defaultUserEmail,
        id: "22222222-2222-2222-2222-222222222222",
        latestConstraint: "Cash budget",
        status: "completed",
      }),
    ]);
  });
});

describe("getRunDetailFromSupabase", () => {
  it("builds a completed-run view model from uploads and recommendations", async () => {
    const detail = await getRunDetailFromSupabase(
      "22222222-2222-2222-2222-222222222222",
      createClient({
        detailRow: {
          cash_budget: 180,
          created_at: "2026-04-10T08:00:00.000Z",
          created_by: defaultUserId,
          error_message: null,
          id: "22222222-2222-2222-2222-222222222222",
          org_id: defaultOrganizationId,
          forecast_outputs: [
            {
              chosen_model: "croston",
              current_cover_days: 1.8,
              demand_mean: 22.4,
              demand_std: 3.1,
              projected_stockout_date_if_no_order: "2026-04-13",
              protection_window_days: 24,
              sku: "ALP-ROPE-01",
              stockout_risk: 0.92,
            },
            {
              chosen_model: "moving_average",
              current_cover_days: 1.7,
              demand_mean: 18.2,
              demand_std: 2.5,
              projected_stockout_date_if_no_order: "2026-04-12",
              protection_window_days: 24,
              sku: "CIT-KIT-03",
              stockout_risk: 0.88,
            },
          ],
          normalized_inbound: [
            {
              eta_date: "2026-04-10",
              qty: 6,
              sku: "ALP-ROPE-01",
            },
            {
              eta_date: "2026-04-11",
              qty: 4,
              sku: "CIT-KIT-03",
            },
          ],
          normalized_inventory: [
            {
              on_hand: 12,
              sku: "ALP-ROPE-01",
            },
            {
              on_hand: 8,
              sku: "CIT-KIT-03",
            },
          ],
          normalized_items: [
            {
              gross_margin_per_unit: 8,
              sku: "ALP-ROPE-01",
              unit_cost: 5,
            },
            {
              gross_margin_per_unit: 4,
              sku: "CIT-KIT-03",
              unit_cost: 3.5,
            },
          ],
          normalized_sales: [
            {
              date: "2026-04-01",
              sku: "ALP-ROPE-01",
              units_sold: 4,
            },
            {
              date: "2026-04-02",
              sku: "ALP-ROPE-01",
              units_sold: 5,
            },
            {
              date: "2026-04-01",
              sku: "CIT-KIT-03",
              units_sold: 3,
            },
          ],
          recommendations: [
            {
              binding_reason:
                "Cash budget keeps the recommendation focused on the highest-value units.",
              expected_margin_protected: 144,
              explanation: {
                stockout_risk: 0.92,
              },
              holding_penalty: 0,
              objective_value: 144,
              projected_cover_days_after_order: 9.2,
              recommended_qty: 18,
              sku: "ALP-ROPE-01",
              spend: 90,
            },
            {
              binding_reason: "MOQ and case pack set the first feasible order quantity.",
              expected_margin_protected: 80,
              explanation: {
                stockout_risk: 0.88,
              },
              holding_penalty: 0,
              objective_value: 80,
              projected_cover_days_after_order: 4.4,
              recommended_qty: 20,
              sku: "CIT-KIT-03",
              spend: 70,
            },
          ],
          review_period_days: 14,
          risk_mode: "aggressive",
          status: "completed",
          supplier_name: "North Dock Supply",
          target_service_level: 0.95,
          uploads: [
            {
              kind: "sales",
              original_filename: "sales.csv",
              row_count: 84,
              storage_path:
                "00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/sales.csv",
            },
            {
              kind: "inventory",
              original_filename: "inventory.csv",
              row_count: 4,
              storage_path:
                "00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222/inventory.csv",
            },
          ],
        },
      }),
    );

    expect(detail).toEqual(
      expect.objectContaining({
        id: "22222222-2222-2222-2222-222222222222",
        status: "completed",
        summary: {
          bindingConstraint: "Cash budget",
          expectedStockoutsAvoided: "2",
          projectedMarginProtected: "EUR 224",
          skuCount: "2",
          totalSpendUsed: "EUR 160",
        },
      }),
    );
    expect(detail?.recommendations[0]).toEqual(
      expect.objectContaining({
        currentCoverDays: "1.8d",
        currentStock: 12,
        forecastDemandOverProtectionWindow: "22.4 units",
        inboundBeforeHorizon: 6,
        projectedCoverAfterOrder: "9.2d",
        projectedStockoutDateIfNoOrder: "2026-04-13",
        recommendedQty: 18,
        reason: "Cash budget keeps the recommendation focused on the highest-value units.",
        selectedForecastModel: "croston",
        sku: "ALP-ROPE-01",
        spend: "EUR 90.00",
        stockoutRisk: "92%",
        unitCost: "EUR 5.00",
      }),
    );
    expect(detail?.recommendations[0]?.counterfactual).toContain("With no order, projected stockout in");
    expect(detail?.uploads).toEqual([
      expect.objectContaining({
        kind: "sales",
        originalFilename: "sales.csv",
      }),
      expect.objectContaining({
        kind: "inventory",
        originalFilename: "inventory.csv",
      }),
    ]);
  });
});

function createClient(input: {
  detailRow?: Record<string, unknown>;
  listRows?: Record<string, unknown>[];
}) {
  const client = {
    from(table: "runs") {
      expect(table).toBe("runs");

      return {
        select(query: string) {
          if (query.includes("uploads(")) {
            return {
              eq(_column: string, value: string) {
                return {
                  maybeSingle: async () => ({
                    data: input.detailRow?.id === value ? input.detailRow : null,
                    error: null,
                  }),
                };
              },
            };
          }

          return {
            order: async () => ({
              data: input.listRows ?? [],
              error: null,
            }),
          };
        },
      };
    },
  } as unknown as SupabaseRunsClient;

  return client;
}
