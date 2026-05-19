import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
await loadEnvIfPresent(path.join(repoRoot, "apps/web/.env.local"));
await loadEnvIfPresent(path.join(repoRoot, ".env"));

const baseUrl = process.env.STOW_QUEUE_BASE_URL ?? "http://127.0.0.1:3100";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const organizationId = "00000000-0000-0000-0000-000000000001";
const createdByUserId = "11111111-1111-1111-1111-111111111111";
const createdByEmail = "ops@northridge.example";
const runId = crypto.randomUUID();
const createdAt = new Date().toISOString();

if (!serviceRoleKey) {
  console.error(
    JSON.stringify(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is required. Copy apps/web/.env.example to apps/web/.env.local and fill it from `pnpm supabase:status`.",
      },
      null,
      2,
    ),
  );
  process.exit(1);
}

const examples = await Promise.all([
  loadExample("sales.csv"),
  loadExample("inventory.csv"),
  loadExample("inbound.csv"),
  loadExample("item_master.csv"),
]);

const [sales, inventory, inbound, itemMaster] = examples;

const packet = {
  cashBudget: 180,
  createdAt,
  createdByEmail,
  createdByUserId,
  defaultLeadTimeDays: 14,
  id: runId,
  orgId: organizationId,
  reviewPeriodDays: 14,
  riskMode: "aggressive",
  status: "queued",
  supplierName: "North Dock Supply",
  targetServiceLevel: 0.95,
  uploads: [
    buildUpload({
      content: sales.content,
      headers: ["sku", "date", "units_sold"],
      kind: "sales",
      mapping: { date: "date", sku: "sku", units_sold: "units_sold" },
      originalFilename: "sales.csv",
      rowCount: sales.rowCount,
      runId,
    }),
    buildUpload({
      content: inventory.content,
      headers: ["sku", "on_hand"],
      kind: "inventory",
      mapping: { on_hand: "on_hand", sku: "sku" },
      originalFilename: "inventory.csv",
      rowCount: inventory.rowCount,
      runId,
    }),
    buildUpload({
      content: inbound.content,
      headers: ["sku", "qty", "eta_date"],
      kind: "inbound",
      mapping: { eta_date: "eta_date", qty: "qty", sku: "sku" },
      originalFilename: "inbound.csv",
      rowCount: inbound.rowCount,
      runId,
    }),
    buildUpload({
      content: itemMaster.content,
      headers: [
        "sku",
        "supplier",
        "unit_cost",
        "case_pack",
        "moq",
        "lead_time_days",
        "selling_price",
        "gross_margin_per_unit",
        "max_stock_days",
        "shelf_life_days",
      ],
      kind: "item_master",
      mapping: {
        case_pack: "case_pack",
        lead_time_days: "lead_time_days",
        moq: "moq",
        sku: "sku",
        supplier: "supplier",
        unit_cost: "unit_cost",
      },
      originalFilename: "item_master.csv",
      rowCount: itemMaster.rowCount,
      runId,
    }),
  ],
};

const response = await fetch(`${baseUrl}/api/runs/queue`, {
  body: JSON.stringify(packet),
  headers: {
    authorization: `Bearer ${serviceRoleKey}`,
    "content-type": "application/json",
  },
  method: "POST",
});

const body = await response.json();

if (!response.ok) {
  console.error(JSON.stringify({ runId, status: response.status, body }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({ runId, body }, null, 2));

async function loadExample(fileName) {
  const content = await readFile(path.join(repoRoot, "examples", fileName), "utf8");
  const rowCount = Math.max(content.trim().split(/\r?\n/).length - 1, 0);
  return { content, rowCount };
}

async function loadEnvIfPresent(filePath) {
  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(filePath);
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw error;
      }
    }
    return;
  }

  let content;
  try {
    content = await readFile(filePath, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
    return;
  }

  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) {
      continue;
    }

    const rawValue = match[2];
    process.env[match[1]] =
      (rawValue.startsWith('"') && rawValue.endsWith('"')) ||
      (rawValue.startsWith("'") && rawValue.endsWith("'"))
        ? rawValue.slice(1, -1)
        : rawValue;
  }
}

function buildUpload({ content, headers, kind, mapping, originalFilename, rowCount, runId }) {
  return {
    columnMapping: mapping,
    kind,
    originalFilename,
    rawContent: content,
    rowCount,
    storagePath: `${organizationId}/${runId}/${originalFilename}`,
    validationSummary: {
      delimiter: ",",
      headers,
      isReady: true,
      missingRequiredColumns: [],
    },
  };
}
