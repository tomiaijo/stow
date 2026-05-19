import {
  buildQueuedRunPacket,
  persistQueuedRunPacketLocally,
  type QueueRunPacketInput,
  type QueuedRunPacket,
  type StorageLike,
} from "@/lib/run-persistence";
import { hasSupabaseEnv } from "@/lib/supabase";

export type QueueRunResult = {
  message: string;
  mode: "local" | "supabase";
  run: QueuedRunPacket;
};

export async function queueRunPacket(
  input: QueueRunPacketInput,
  options?: {
    fetchImpl?: typeof fetch;
    idFactory?: () => string;
    now?: () => Date;
    preferSupabase?: boolean;
    storage?: StorageLike | null;
  },
): Promise<QueueRunResult> {
  const run = buildQueuedRunPacket(input, {
    idFactory: options?.idFactory ?? (() => crypto.randomUUID()),
    now: options?.now ?? (() => new Date()),
  });
  const preferSupabase = options?.preferSupabase ?? hasSupabaseEnv;

  if (!preferSupabase) {
    persistQueuedRunPacketLocally(run, options?.storage);
    return {
      message: "Run queued in this browser. Open it from Runs.",
      mode: "local",
      run,
    };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  let response: Response;

  try {
    response = await fetchImpl("/api/runs/queue", {
      body: JSON.stringify(run),
      headers: {
        "Content-Type": "application/json",
      },
      method: "POST",
    });
  } catch {
    persistQueuedRunPacketLocally(run, options?.storage);
    return {
      message:
        "We couldn't reach the shared workspace, so the run was saved in this browser instead.",
      mode: "local",
      run,
    };
  }

  if (!response.ok) {
    throw new Error(await readQueueError(response));
  }

  persistQueuedRunPacketLocally(run, options?.storage);

  return {
    message: "Run queued. You can follow it from Runs.",
    mode: "supabase",
    run,
  };
}

async function readQueueError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    if (payload.error) {
      return payload.error;
    }
  } catch {
    // Fall through to the generic status message.
  }

  return `Queue request failed with status ${response.status}.`;
}
