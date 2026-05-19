import type { RiskMode, RunStatus, UploadKind } from "@stow/shared";

import {
  defaultUserEmail,
  defaultUserId,
  formatEuroValue,
  type RunsDeskRow,
} from "./run-persistence";

type SupabaseError = {
  message: string;
};

type SupabaseResult<TData> = PromiseLike<{
  data: TData;
  error: SupabaseError | null;
}>;

type RunRecommendationRow = {
  binding_reason: string;
  expected_margin_protected: number;
  explanation: unknown;
  holding_penalty: number;
  objective_value: number;
  projected_cover_days_after_order: number;
  recommended_qty: number;
  sku: string;
  spend: number;
};

type RunForecastRow = {
  chosen_model: string;
  current_cover_days: number;
  demand_mean: number;
  demand_std: number;
  projected_stockout_date_if_no_order: string | null;
  protection_window_days: number;
  sku: string;
  stockout_risk: number;
};

type RunNormalizedInboundRow = {
  eta_date: string;
  qty: number;
  sku: string;
};

type RunNormalizedInventoryRow = {
  on_hand: number;
  sku: string;
};

type RunNormalizedItemRow = {
  gross_margin_per_unit: number | null;
  sku: string;
  unit_cost: number;
};

type RunNormalizedSaleRow = {
  date: string;
  sku: string;
  units_sold: number;
};

type RunUploadRow = {
  kind: UploadKind;
  original_filename: string;
  row_count: number | null;
  storage_path: string;
};

type RunListRow = {
  cash_budget: number;
  created_at: string;
  created_by: string;
  error_message: string | null;
  id: string;
  org_id: string;
  recommendations: Array<Pick<RunRecommendationRow, "binding_reason" | "objective_value">> | null;
  status: RunStatus;
  supplier_name: string | null;
};

type RunDetailRow = {
  cash_budget: number;
  created_at: string;
  created_by: string;
  error_message: string | null;
  id: string;
  org_id: string;
  forecast_outputs: RunForecastRow[] | null;
  normalized_inbound: RunNormalizedInboundRow[] | null;
  normalized_inventory: RunNormalizedInventoryRow[] | null;
  normalized_items: RunNormalizedItemRow[] | null;
  normalized_sales: RunNormalizedSaleRow[] | null;
  recommendations: RunRecommendationRow[] | null;
  review_period_days: number;
  risk_mode: RiskMode;
  status: RunStatus;
  supplier_name: string | null;
  target_service_level: number;
  uploads: RunUploadRow[] | null;
};

export type SupabaseRunsClient = {
  from(table: "runs"): {
    select(query: string): {
      eq(column: string, value: string): {
        maybeSingle(): SupabaseResult<RunDetailRow | null>;
      };
      order(column: string, options: { ascending: boolean }): SupabaseResult<RunListRow[] | null>;
    };
  };
};

export type SupabaseRunRecommendation = {
  bindingReason: string;
  counterfactual: string;
  currentCoverDays: string;
  currentStock: number;
  expectedMarginProtected: string;
  forecastDemandOverProtectionWindow: string;
  holdingPenalty: string;
  inboundBeforeHorizon: number;
  projectedCoverAfterOrder: string;
  projectedStockoutDateIfNoOrder: string | null;
  reason: string;
  recommendedQty: number;
  recentSalesSummary: string;
  selectedForecastModel: string;
  sku: string;
  spend: string;
  stockoutRisk: string | null;
  unitCost: string;
};

export type SupabaseRunUpload = {
  kind: UploadKind;
  originalFilename: string;
  rowCount: number | null;
  storagePath: string;
};

export type SupabaseRunSummary = {
  bindingConstraint: string;
  expectedStockoutsAvoided: string;
  projectedMarginProtected: string;
  skuCount: string;
  totalSpendUsed: string;
};

export type SupabaseRunDetail = {
  cashBudget: number;
  createdAt: string;
  errorMessage: string | null;
  id: string;
  orgId: string;
  recommendations: SupabaseRunRecommendation[];
  reviewPeriodDays: number;
  riskMode: RiskMode;
  source: "supabase";
  status: RunStatus;
  supplierName: string;
  summary: SupabaseRunSummary | null;
  targetServiceLevel: number;
  uploads: SupabaseRunUpload[];
};

export async function listRunsFromSupabase(client: SupabaseRunsClient): Promise<RunsDeskRow[]> {
  const { data, error } = await client
    .from("runs")
    .select(
      "id, org_id, created_at, status, supplier_name, cash_budget, created_by, error_message, recommendations(binding_reason, objective_value)",
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? [])
    .map((row) => ({
      cashBudget: formatEuroValue(row.cash_budget),
      createdAt: row.created_at,
      createdBy: formatCreator(row.created_by),
      id: row.id,
      isPersistedLocally: false,
      latestConstraint: deriveLatestConstraint(row),
      orgId: row.org_id,
      status: row.status,
      supplierName: row.supplier_name,
    }))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function getRunDetailFromSupabase(
  runId: string,
  client: SupabaseRunsClient,
): Promise<SupabaseRunDetail | null> {
  const { data, error } = await client
    .from("runs")
    .select(
      "id, org_id, created_at, status, supplier_name, cash_budget, review_period_days, target_service_level, risk_mode, error_message, created_by, uploads(kind, storage_path, original_filename, row_count), recommendations(sku, recommended_qty, spend, projected_cover_days_after_order, expected_margin_protected, holding_penalty, objective_value, binding_reason, explanation), forecast_outputs(sku, chosen_model, protection_window_days, demand_mean, demand_std, current_cover_days, projected_stockout_date_if_no_order, stockout_risk), normalized_items(sku, unit_cost, gross_margin_per_unit), normalized_inventory(sku, on_hand), normalized_inbound(sku, qty, eta_date), normalized_sales(sku, date, units_sold)",
    )
    .eq("id", runId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  const sortedRecommendations = [...(data.recommendations ?? [])].sort(
    (left, right) => right.objective_value - left.objective_value,
  );
  const forecastsBySku = new Map((data.forecast_outputs ?? []).map((row) => [row.sku, row]));
  const itemsBySku = new Map((data.normalized_items ?? []).map((row) => [row.sku, row]));
  const inventoryBySku = new Map((data.normalized_inventory ?? []).map((row) => [row.sku, row]));
  const inboundBySku = groupBySku(data.normalized_inbound ?? []);
  const salesBySku = groupBySku(data.normalized_sales ?? []);
  const summary = buildRunSummary(sortedRecommendations, data.status);

  return {
    cashBudget: data.cash_budget,
    createdAt: data.created_at,
    errorMessage: data.error_message,
    id: data.id,
    orgId: data.org_id,
    recommendations: sortedRecommendations.map((row) => {
      const forecast = forecastsBySku.get(row.sku);
      const item = itemsBySku.get(row.sku);
      const inventory = inventoryBySku.get(row.sku);
      const inbound = inboundBySku.get(row.sku) ?? [];
      const sales = salesBySku.get(row.sku) ?? [];
      const inboundBeforeHorizon = calculateInboundBeforeHorizon(inbound, forecast, sales, data.created_at);
      const stockoutRisk = formatStockoutRiskFromForecast(forecast) ?? formatStockoutRisk(row.explanation);
      const projectedStockoutDate = forecast?.projected_stockout_date_if_no_order ?? null;
      const spend = formatMoneyWithCents(row.spend);
      const expectedMarginProtected = formatMoneyWithCents(row.expected_margin_protected);

      return {
        bindingReason: row.binding_reason,
        counterfactual: buildCounterfactual({
          expectedMarginProtected,
          projectedStockoutDateIfNoOrder: projectedStockoutDate,
          recommendedQty: row.recommended_qty,
          spend,
          createdAt: data.created_at,
        }),
        currentCoverDays: formatDays(forecast?.current_cover_days ?? 0),
        currentStock: inventory?.on_hand ?? 0,
        expectedMarginProtected,
        forecastDemandOverProtectionWindow: `${(forecast?.demand_mean ?? 0).toFixed(1)} units`,
        holdingPenalty: formatMoneyWithCents(row.holding_penalty),
        inboundBeforeHorizon,
        projectedCoverAfterOrder: formatDays(row.projected_cover_days_after_order),
        projectedStockoutDateIfNoOrder: projectedStockoutDate,
        reason: row.binding_reason,
        recommendedQty: row.recommended_qty,
        recentSalesSummary: buildRecentSalesSummary(sales),
        selectedForecastModel: forecast?.chosen_model ?? "unknown",
        sku: row.sku,
        spend,
        stockoutRisk,
        unitCost: formatMoneyWithCents(item?.unit_cost ?? 0),
      };
    }),
    reviewPeriodDays: data.review_period_days,
    riskMode: data.risk_mode,
    source: "supabase",
    status: data.status,
    supplierName: data.supplier_name ?? "Unassigned supplier",
    summary,
    targetServiceLevel: data.target_service_level,
    uploads: (data.uploads ?? []).map((upload) => ({
      kind: upload.kind,
      originalFilename: upload.original_filename,
      rowCount: upload.row_count,
      storagePath: upload.storage_path,
    })),
  };
}

function deriveLatestConstraint(row: RunListRow): string {
  if (row.status === "failed" && row.error_message?.trim()) {
    return row.error_message.trim();
  }

  const bindingReason = [...(row.recommendations ?? [])]
    .sort((left, right) => right.objective_value - left.objective_value)
    .map((recommendation) => simplifyConstraint(recommendation.binding_reason))
    .find(Boolean);

  if (bindingReason) {
    return bindingReason;
  }

  if (row.status === "queued") {
    return "Worker pickup pending";
  }

  if (row.status === "processing") {
    return "Worker executing";
  }

  if (row.status === "failed") {
    return "Run failed";
  }

  return "Awaiting results";
}

function buildRunSummary(
  recommendations: RunRecommendationRow[],
  status: RunStatus,
): SupabaseRunSummary | null {
  if (status !== "completed" || recommendations.length === 0) {
    return null;
  }

  const totalSpend = recommendations.reduce((sum, row) => sum + row.spend, 0);
  const totalMarginProtected = recommendations.reduce(
    (sum, row) => sum + row.expected_margin_protected,
    0,
  );
  const stockoutsAvoided = recommendations.filter((row) => row.recommended_qty > 0).length;
  const topRecommendation = recommendations[0];

  return {
    bindingConstraint: simplifyConstraint(topRecommendation?.binding_reason) ?? "Completed run",
    expectedStockoutsAvoided: String(stockoutsAvoided),
    projectedMarginProtected: formatEuroValue(totalMarginProtected),
    skuCount: String(recommendations.length),
    totalSpendUsed: formatEuroValue(totalSpend),
  };
}

function calculateInboundBeforeHorizon(
  inbound: RunNormalizedInboundRow[],
  forecast: RunForecastRow | undefined,
  sales: RunNormalizedSaleRow[],
  createdAt: string,
): number {
  if (inbound.length === 0) {
    return 0;
  }

  const horizonDate = new Date(resolveAsOfDate(sales, createdAt));
  horizonDate.setDate(horizonDate.getDate() + (forecast?.protection_window_days ?? 0));

  return inbound
    .filter((shipment) => new Date(shipment.eta_date) <= horizonDate)
    .reduce((sum, shipment) => sum + shipment.qty, 0);
}

function buildRecentSalesSummary(sales: RunNormalizedSaleRow[]): string {
  if (sales.length === 0) {
    return "No recent sales history captured for this SKU.";
  }

  const recentSales = [...sales]
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-7);
  const totalUnits = recentSales.reduce((sum, row) => sum + row.units_sold, 0);
  const averageUnits = totalUnits / recentSales.length;

  return `${totalUnits} units sold across the latest ${recentSales.length} recorded day${recentSales.length === 1 ? "" : "s"} (${averageUnits.toFixed(1)} per day).`;
}

function buildCounterfactual(input: {
  createdAt: string;
  expectedMarginProtected: string;
  projectedStockoutDateIfNoOrder: string | null;
  recommendedQty: number;
  spend: string;
}): string {
  const stockoutFragment = input.projectedStockoutDateIfNoOrder
    ? `With no order, projected stockout in ${daysBetween(input.createdAt, input.projectedStockoutDateIfNoOrder)} days.`
    : "With no order, a stockout is not currently projected inside the modeled window.";

  return `${stockoutFragment} Ordering ${input.recommendedQty} units protects an estimated ${input.expectedMarginProtected} margin while using ${input.spend} of cash.`;
}

function formatCreator(createdByUserId: string): string {
  return createdByUserId === defaultUserId ? defaultUserEmail : createdByUserId;
}

function simplifyConstraint(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  const verbMatch = trimmed.match(
    /^(.+?)\s+(keeps?|set|sets|caps?|limits?|constrains?|blocks?|prevents?)\b/i,
  );

  if (verbMatch?.[1]) {
    return verbMatch[1].trim();
  }

  const sentence = trimmed.split(/[.!?]/, 1)[0]?.trim() ?? trimmed;
  return sentence || null;
}

function formatMoneyWithCents(value: number): string {
  return `EUR ${value.toFixed(2)}`;
}

function formatDays(value: number): string {
  return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}d`;
}

function formatStockoutRiskFromForecast(forecast: RunForecastRow | undefined): string | null {
  if (!forecast) {
    return null;
  }

  return `${Math.round(forecast.stockout_risk * 100)}%`;
}

function formatStockoutRisk(explanation: unknown): string | null {
  if (!isRecord(explanation)) {
    return null;
  }

  const stockoutRisk = explanation.stockout_risk;
  if (typeof stockoutRisk !== "number" || Number.isNaN(stockoutRisk)) {
    return null;
  }

  return `${Math.round(stockoutRisk * 100)}%`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function groupBySku<T extends { sku: string }>(rows: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();

  for (const row of rows) {
    grouped.set(row.sku, [...(grouped.get(row.sku) ?? []), row]);
  }

  return grouped;
}

function resolveAsOfDate(sales: RunNormalizedSaleRow[], createdAt: string): string {
  const latestSale = [...sales].sort((left, right) => right.date.localeCompare(left.date))[0];
  return latestSale?.date ?? createdAt.slice(0, 10);
}

function daysBetween(startIso: string, endIso: string): number {
  const start = new Date(startIso);
  const end = new Date(endIso);
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
}
