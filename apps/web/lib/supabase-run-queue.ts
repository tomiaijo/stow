import type { QueuedRunPacket } from "@/lib/run-persistence";

type SupabaseErrorResult = {
  error: null | {
    message: string;
  };
};

type SupabaseResultLike = PromiseLike<SupabaseErrorResult> | SupabaseErrorResult;

export type SupabaseRunQueueClient = {
  from(table: "runs"): {
    insert(values: Record<string, unknown>): SupabaseResultLike;
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): SupabaseResultLike;
    };
  };
  from(table: "uploads"): {
    insert(values: Record<string, unknown>[]): SupabaseResultLike;
  };
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Blob,
        options: {
          contentType: string;
          upsert: boolean;
        },
      ): SupabaseResultLike;
    };
  };
};

export async function queueRunPacketInSupabase(
  packet: QueuedRunPacket,
  client: SupabaseRunQueueClient,
): Promise<QueuedRunPacket> {
  let runCreated = false;

  try {
    await throwIfError(
      await client.from("runs").insert({
        id: packet.id,
        org_id: packet.orgId,
        created_by: packet.createdByUserId,
        supplier_name: packet.supplierName,
        status: "draft",
        cash_budget: packet.cashBudget,
        default_lead_time_days: packet.defaultLeadTimeDays,
        review_period_days: packet.reviewPeriodDays,
        target_service_level: packet.targetServiceLevel,
        risk_mode: packet.riskMode,
        created_at: packet.createdAt,
      }),
    );
    runCreated = true;

    const storage = client.storage.from("run-uploads");
    for (const upload of packet.uploads) {
      await throwIfError(
        await storage.upload(
          upload.storagePath,
          new Blob([upload.rawContent], { type: "text/csv" }),
          {
            contentType: "text/csv",
            upsert: false,
          },
        ),
      );
    }

    await throwIfError(
      await client.from("uploads").insert(
        packet.uploads.map((upload) => ({
          run_id: packet.id,
          kind: upload.kind,
          storage_path: upload.storagePath,
          original_filename: upload.originalFilename,
          column_mapping: upload.columnMapping,
          validation_summary: upload.validationSummary,
          row_count: upload.rowCount,
        })),
      ),
    );

    await throwIfError(
      await client.from("runs").update({ error_message: null, status: "queued" }).eq("id", packet.id),
    );

    return packet;
  } catch (error) {
    if (runCreated) {
      const message = error instanceof Error ? error.message : "Failed to queue run packet.";
      await client
        .from("runs")
        .update({ error_message: message, status: "failed" })
        .eq("id", packet.id);
    }

    throw error;
  }
}

async function throwIfError(result: SupabaseResultLike): Promise<void> {
  const resolved = await result;
  if (resolved.error) {
    throw new Error(resolved.error.message);
  }
}
