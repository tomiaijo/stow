import type { RunStatus, RunSummary } from "@stow/shared";

export type DashboardMetric = {
  label: string;
  note: string;
  tone: "copper" | "ink" | "sage";
  value: string;
};

export type RecommendationRow = {
  currentCoverDays: string;
  projectedCoverAfterOrder: string;
  reason: string;
  recommendedQty: number;
  sku: string;
  spend: string;
  stockoutDate: string;
  stockoutRisk: string;
  unitCost: string;
};

export const runSummaries: Array<
  RunSummary & {
    cashBudget: string;
    createdBy: string;
    latestConstraint: string;
  }
> = [
  {
    id: "22222222-2222-2222-2222-222222222222",
    orgId: "00000000-0000-0000-0000-000000000001",
    createdAt: "2026-04-08T10:15:00.000Z",
    status: "completed",
    supplierName: "North Dock Supply",
    cashBudget: "EUR 180",
    createdBy: "ops@northridge.example",
    latestConstraint: "Cash budget",
  },
  {
    id: "22222222-2222-2222-2222-222222222223",
    orgId: "00000000-0000-0000-0000-000000000001",
    createdAt: "2026-04-07T14:40:00.000Z",
    status: "processing",
    supplierName: "North Dock Supply",
    cashBudget: "EUR 220",
    createdBy: "planner@northridge.example",
    latestConstraint: "Forecast refresh",
  },
  {
    id: "22222222-2222-2222-2222-222222222224",
    orgId: "00000000-0000-0000-0000-000000000001",
    createdAt: "2026-04-06T09:05:00.000Z",
    status: "failed",
    supplierName: "Harbor Side Outlet",
    cashBudget: "EUR 150",
    createdBy: "ops@northridge.example",
    latestConstraint: "Missing lead time",
  },
];

export const dashboardMetrics: DashboardMetric[] = [
  {
    label: "Spend used",
    note: "Used in the last completed run",
    tone: "copper",
    value: "EUR 160 / 180",
  },
  {
    label: "Shortages covered",
    note: "At-risk lines covered by the recommendation",
    tone: "sage",
    value: "2 of 3 at risk",
  },
  {
    label: "Margin held",
    note: "Gross margin protected by the chosen lines",
    tone: "ink",
    value: "EUR 224",
  },
];

export const runStatusCopy: Record<RunStatus, string> = {
  completed: "Completed",
  draft: "Draft",
  failed: "Failed",
  processing: "Processing",
  queued: "Queued",
};

export const recommendationRows: RecommendationRow[] = [
  {
    sku: "ALP-ROPE-01",
    recommendedQty: 18,
    unitCost: "EUR 5.00",
    spend: "EUR 90.00",
    currentCoverDays: "1.8d",
    projectedCoverAfterOrder: "5.8d",
    stockoutDate: "2026-04-13",
    stockoutRisk: "92%",
    reason: "Budget caps a larger buy, but 18 units still protect the most margin.",
  },
  {
    sku: "CIT-KIT-03",
    recommendedQty: 20,
    unitCost: "EUR 3.50",
    spend: "EUR 70.00",
    currentCoverDays: "1.7d",
    projectedCoverAfterOrder: "4.4d",
    stockoutDate: "2026-04-12",
    stockoutRisk: "88%",
    reason: "MOQ and case pack set the first feasible order size for this shortage.",
  },
  {
    sku: "BRC-CRATE-02",
    recommendedQty: 0,
    unitCost: "EUR 12.00",
    spend: "EUR 0.00",
    currentCoverDays: "12.2d",
    projectedCoverAfterOrder: "12.2d",
    stockoutDate: "2026-05-04",
    stockoutRisk: "18%",
    reason: "Current stock plus inbound already cover the review window, so cash goes elsewhere.",
  },
];

export const resultsSummary = {
  bindingConstraint: "Cash budget",
  expectedStockoutsAvoided: "2",
  projectedMarginProtected: "EUR 224",
  skuCount: "3",
  totalSpendUsed: "EUR 160",
};

export const suppliers = [
  "North Dock Supply",
  "Harbor Side Outlet",
  "Anchor Ridge Imports",
];
