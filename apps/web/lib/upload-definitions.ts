export type UploadKind = "sales" | "inventory" | "inbound" | "item_master";

export type UploadConfig = {
  canonicalFilename: string;
  kind: UploadKind;
  label: string;
  note: string;
  optionalColumns?: string[];
  requiredColumns: string[];
};

export const uploadKinds: UploadConfig[] = [
  {
    canonicalFilename: "sales.csv",
    kind: "sales",
    label: "Sales history",
    note: "Recent sales by SKU and day.",
    requiredColumns: ["sku", "date", "units_sold"],
  },
  {
    canonicalFilename: "inventory.csv",
    kind: "inventory",
    label: "Inventory on hand",
    note: "Current stock on hand by SKU.",
    requiredColumns: ["sku", "on_hand"],
  },
  {
    canonicalFilename: "inbound.csv",
    kind: "inbound",
    label: "Open inbound",
    note: "Optional open inbound stock with expected arrival dates.",
    requiredColumns: ["sku", "qty", "eta_date"],
  },
  {
    canonicalFilename: "item_master.csv",
    kind: "item_master",
    label: "Item master",
    note: "Item costs, packs, minimums, and lead times.",
    optionalColumns: [
      "case_pack",
      "moq",
      "lead_time_days",
      "selling_price",
      "gross_margin_per_unit",
      "max_stock_days",
      "shelf_life_days",
    ],
    requiredColumns: ["sku", "supplier", "unit_cost"],
  },
];

const aliasesByCanonicalColumn: Record<string, string[]> = {
  case_pack: ["case pack", "pack size", "case_size", "pack_qty"],
  date: ["sold on", "sale date", "order date", "day sold"],
  eta_date: ["eta", "eta date", "expected arrival", "expected arrival date"],
  gross_margin_per_unit: ["gross margin", "margin", "gross margin per unit"],
  lead_time_days: ["lead time", "lead time days", "leadtime", "supplier lead time"],
  max_stock_days: ["max stock days", "maximum stock days"],
  moq: ["minimum order quantity", "min order qty"],
  on_hand: ["on hand", "available", "stock on hand", "inventory"],
  qty: ["quantity", "incoming qty", "inbound qty"],
  selling_price: ["selling price", "retail price"],
  shelf_life_days: ["shelf life days", "shelf life"],
  sku: ["sku code", "product sku", "item sku", "item code", "item number"],
  supplier: ["vendor", "supplier name"],
  unit_cost: ["cost", "cost per unit", "unit price"],
  units_sold: ["units", "units sold", "qty sold", "sold units", "daily movement"],
};

export function getUploadConfig(kind: UploadKind): UploadConfig {
  const config = uploadKinds.find((upload) => upload.kind === kind);
  if (!config) {
    throw new Error(`Unknown upload kind: ${kind}`);
  }
  return config;
}

export function buildSuggestedMapping(
  kind: UploadKind,
  headers: string[],
): Record<string, string> {
  const normalizedByHeader = new Map(headers.map((header) => [header, normalizeHeader(header)]));
  const config = getUploadConfig(kind);
  const canonicalColumns = [
    ...config.requiredColumns,
    ...(config.optionalColumns ?? []),
  ];

  return canonicalColumns.reduce<Record<string, string>>(
    (mapping, canonicalColumn) => {
      const directMatch = headers.find(
        (header) => normalizedByHeader.get(header) === normalizeHeader(canonicalColumn),
      );
      if (directMatch) {
        mapping[canonicalColumn] = directMatch;
        return mapping;
      }

      const aliasMatch = headers.find((header) => {
        const normalizedHeader = normalizedByHeader.get(header) ?? "";
        return (aliasesByCanonicalColumn[canonicalColumn] ?? []).some(
          (alias) => normalizedHeader === normalizeHeader(alias),
        );
      });
      if (aliasMatch) {
        mapping[canonicalColumn] = aliasMatch;
      }

      return mapping;
    },
    {},
  );
}

export function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
