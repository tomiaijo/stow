import { buildQueuedRunPacket } from "./run-persistence";
import {
  queueRunPacketInSupabase,
  type SupabaseRunQueueClient,
} from "./supabase-run-queue";
import { analyzeCsvUpload } from "./upload-flow";

describe("queueRunPacketInSupabase", () => {
  it("creates a draft run, uploads the source files, and then marks the run queued", async () => {
    const packet = buildQueuedRunPacket(
      {
        cashBudgetInput: "180",
        defaultLeadTimeDaysInput: "21",
        drafts: buildDrafts(),
        reviewPeriodDaysInput: "14",
        riskMode: "aggressive",
        supplierName: "North Dock Supply",
        targetServiceLevelInput: "95%",
      },
      {
        idFactory: () => "44444444-4444-4444-4444-444444444444",
        now: () => new Date("2026-04-10T08:00:00.000Z"),
      },
    );
    const recorder = createRecorder();

    await queueRunPacketInSupabase(packet, recorder.client);

    expect(recorder.runInserts).toEqual([
      {
        cash_budget: 180,
        created_at: "2026-04-10T08:00:00.000Z",
        created_by: "11111111-1111-1111-1111-111111111111",
        default_lead_time_days: 21,
        id: "44444444-4444-4444-4444-444444444444",
        org_id: "00000000-0000-0000-0000-000000000001",
        review_period_days: 14,
        risk_mode: "aggressive",
        status: "draft",
        supplier_name: "North Dock Supply",
        target_service_level: 0.95,
      },
    ]);
    expect(recorder.uploadPaths).toEqual([
      "00000000-0000-0000-0000-000000000001/44444444-4444-4444-4444-444444444444/sales.csv",
      "00000000-0000-0000-0000-000000000001/44444444-4444-4444-4444-444444444444/inventory.csv",
      "00000000-0000-0000-0000-000000000001/44444444-4444-4444-4444-444444444444/inbound.csv",
      "00000000-0000-0000-0000-000000000001/44444444-4444-4444-4444-444444444444/item_master.csv",
    ]);
    expect(recorder.uploadRowInserts).toHaveLength(4);
    expect(recorder.runUpdates).toEqual([
      {
        matchId: "44444444-4444-4444-4444-444444444444",
        values: {
          error_message: null,
          status: "queued",
        },
      },
    ]);
  });

  it("marks the run failed if one of the storage uploads errors", async () => {
    const packet = buildQueuedRunPacket(
      {
        cashBudgetInput: "180",
        defaultLeadTimeDaysInput: "21",
        drafts: buildDrafts(),
        reviewPeriodDaysInput: "14",
        riskMode: "aggressive",
        supplierName: "North Dock Supply",
        targetServiceLevelInput: "95%",
      },
      {
        idFactory: () => "44444444-4444-4444-4444-444444444444",
        now: () => new Date("2026-04-10T08:00:00.000Z"),
      },
    );
    const recorder = createRecorder({
      failUploadAtPath:
        "00000000-0000-0000-0000-000000000001/44444444-4444-4444-4444-444444444444/inventory.csv",
    });

    await expect(queueRunPacketInSupabase(packet, recorder.client)).rejects.toThrow(
      "upload failed for inventory.csv",
    );
    expect(recorder.runUpdates).toEqual([
      {
        matchId: "44444444-4444-4444-4444-444444444444",
        values: {
          error_message: "upload failed for inventory.csv",
          status: "failed",
        },
      },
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

function createRecorder(options?: { failUploadAtPath?: string }) {
  const runInserts: Record<string, unknown>[] = [];
  const runUpdates: Array<{ matchId: string; values: Record<string, unknown> }> = [];
  const uploadRowInserts: Record<string, unknown>[] = [];
  const uploadPaths: string[] = [];

  const client = {
    from(table: "runs" | "uploads") {
      if (table === "runs") {
        return {
          insert: async (values: Record<string, unknown>) => {
            runInserts.push(values);
            return { error: null };
          },
          update: (values: Record<string, unknown>) => ({
            eq: async (_column: string, matchId: string) => {
              runUpdates.push({ matchId, values });
              return { error: null };
            },
          }),
        };
      }

      return {
        insert: async (values: Record<string, unknown>[]) => {
          uploadRowInserts.push(...values);
          return { error: null };
        },
      };
    },
    storage: {
      from: (bucket: string) => {
        void bucket;

        return {
          upload: async (path: string) => {
            uploadPaths.push(path);

            if (path === options?.failUploadAtPath) {
              return { error: { message: "upload failed for inventory.csv" } };
            }

            return { error: null };
          },
        };
      },
    },
  } as unknown as SupabaseRunQueueClient;

  return {
    client,
    runInserts,
    runUpdates,
    uploadPaths,
    uploadRowInserts,
  };
}
