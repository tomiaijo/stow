import type { SupabaseRunDetail } from "./supabase-runs";

export function buildRunExportCsv(run: SupabaseRunDetail): string {
  const header = [
    "sku",
    "recommended_qty",
    "unit_cost",
    "spend",
    "current_cover_days",
    "projected_cover_days_after_order",
    "projected_stockout_date_if_no_order",
    "stockout_risk",
    "reason",
  ];

  const rows = run.recommendations.map((recommendation) => [
    recommendation.sku,
    String(recommendation.recommendedQty),
    recommendation.unitCost,
    recommendation.spend,
    recommendation.currentCoverDays,
    recommendation.projectedCoverAfterOrder,
    recommendation.projectedStockoutDateIfNoOrder ?? "",
    recommendation.stockoutRisk ?? "",
    recommendation.reason,
  ]);

  return [header, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\n");
}

function escapeCsvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }

  return value;
}
