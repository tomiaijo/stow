import {
  localRunPacketsStorageKey,
  type StorageLike,
} from "./run-persistence";
import { queueRunPacket } from "./run-queue-client";
import { analyzeCsvUpload } from "./upload-flow";

describe("queueRunPacket", () => {
  it("posts the prepared packet to the queue API when Supabase is preferred", async () => {
    const storage = createMemoryStorage();
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "55555555-5555-5555-5555-555555555555" }), {
        status: 200,
      }),
    );

    const result = await queueRunPacket(
      {
        cashBudgetInput: "180",
        defaultLeadTimeDaysInput: "14",
        drafts: buildDrafts(),
        reviewPeriodDaysInput: "14",
        riskMode: "aggressive",
        supplierName: "North Dock Supply",
        targetServiceLevelInput: "95%",
      },
      {
        fetchImpl,
        idFactory: () => "55555555-5555-5555-5555-555555555555",
        now: () => new Date("2026-04-10T09:00:00.000Z"),
        preferSupabase: true,
        storage,
      },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("/api/runs/queue");
    expect(result.mode).toBe("supabase");
    expect(JSON.parse(storage.getItem(localRunPacketsStorageKey) ?? "[]")).toEqual([
      expect.objectContaining({
        id: "55555555-5555-5555-5555-555555555555",
        status: "queued",
      }),
    ]);
  });

  it("falls back to local persistence when the queue API is unreachable", async () => {
    const storage = createMemoryStorage();
    const fetchImpl = vi.fn().mockRejectedValue(new Error("network down"));

    const result = await queueRunPacket(
      {
        cashBudgetInput: "180",
        defaultLeadTimeDaysInput: "14",
        drafts: buildDrafts(),
        reviewPeriodDaysInput: "14",
        riskMode: "aggressive",
        supplierName: "North Dock Supply",
        targetServiceLevelInput: "95%",
      },
      {
        fetchImpl,
        idFactory: () => "55555555-5555-5555-5555-555555555555",
        now: () => new Date("2026-04-10T09:00:00.000Z"),
        preferSupabase: true,
        storage,
      },
    );

    expect(result.mode).toBe("local");
    expect(JSON.parse(storage.getItem(localRunPacketsStorageKey) ?? "[]")).toEqual([
      expect.objectContaining({
        id: "55555555-5555-5555-5555-555555555555",
        status: "queued",
      }),
    ]);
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
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
      ),
      content:
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
      fileName: "item_master.csv",
    },
    sales: {
      analysis: analyzeCsvUpload("sales", "sku,date,units_sold\nROPE-01,2026-04-01,4"),
      content: "sku,date,units_sold\nROPE-01,2026-04-01,4",
      fileName: "sales.csv",
    },
  };
}

function createMemoryStorage(): StorageLike {
  const values = new Map<string, string>();

  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}
