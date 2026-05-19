import { NextResponse } from "next/server";

import {
  getActiveOrganizationContext,
  type ActiveOrganizationClient,
} from "@/lib/active-organization";
import { getVerifiedAuthSession } from "@/lib/auth-session";
import { type QueuedRunPacket } from "@/lib/run-persistence";
import { queueRunPacketInSupabase } from "@/lib/supabase-run-queue";
import {
  createSupabaseAuthenticatedServerClient,
  createSupabaseServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";
import type { SupabaseRunQueueClient } from "@/lib/supabase-run-queue";

export async function POST(request: Request) {
  if (!hasSupabaseEnv) {
    return NextResponse.json(
      { error: "Supabase server environment variables are not configured." },
      { status: 503 },
    );
  }

  try {
    const body = (await request.json()) as Partial<QueuedRunPacket>;
    const parsedPacket = parseQueuedRunPacket(body);
    const serviceRoleClient = getServiceRoleQueueClient(request);

    if (serviceRoleClient) {
      const packet = {
        ...parsedPacket,
        uploads: parsedPacket.uploads.map((upload) => ({
          ...upload,
          storagePath: buildUploadStoragePath(parsedPacket.orgId, parsedPacket.id, upload),
        })),
      };

      await queueRunPacketInSupabase(packet, serviceRoleClient);

      return NextResponse.json({
        id: packet.id,
        status: "queued",
      });
    }

    const authSession = await getVerifiedAuthSession();
    if (!authSession) {
      return NextResponse.json({ error: "Sign in to queue a run." }, { status: 401 });
    }

    const client = createSupabaseAuthenticatedServerClient(authSession.accessToken);
    const activeOrganization = await getActiveOrganizationContext(
      client as unknown as ActiveOrganizationClient,
      authSession.user,
    );
    if (!activeOrganization) {
      return NextResponse.json(
        { error: "Create a workspace before queueing a run." },
        { status: 400 },
      );
    }

    const packet = {
      ...parsedPacket,
      orgId: activeOrganization.orgId,
      createdByEmail: authSession.user.email ?? "planner@example.com",
      createdByUserId: authSession.user.id,
      uploads: parsedPacket.uploads.map((upload) => ({
        ...upload,
        storagePath: buildUploadStoragePath(activeOrganization.orgId, parsedPacket.id, upload),
      })),
    };

    await queueRunPacketInSupabase(packet, client);

    return NextResponse.json({
      id: packet.id,
      status: "queued",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to queue run packet.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

function getServiceRoleQueueClient(request: Request): SupabaseRunQueueClient | null {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authorizationHeader = request.headers.get("authorization");

  if (!serviceRoleKey || authorizationHeader !== `Bearer ${serviceRoleKey}`) {
    return null;
  }

  return createSupabaseServerClient() as unknown as SupabaseRunQueueClient;
}

function buildUploadStoragePath(
  organizationId: string,
  runId: string,
  upload: QueuedRunPacket["uploads"][number],
): string {
  const filename = upload.storagePath.split("/").pop() || `${upload.kind}.csv`;
  return `${organizationId}/${runId}/${filename}`;
}

function parseQueuedRunPacket(value: Partial<QueuedRunPacket>): QueuedRunPacket {
  if (
    !value ||
    typeof value !== "object" ||
    typeof value.id !== "string" ||
    typeof value.orgId !== "string" ||
    typeof value.createdByUserId !== "string" ||
    typeof value.createdByEmail !== "string" ||
    typeof value.createdAt !== "string" ||
    typeof value.supplierName !== "string" ||
    typeof value.cashBudget !== "number" ||
    typeof value.defaultLeadTimeDays !== "number" ||
    typeof value.reviewPeriodDays !== "number" ||
    typeof value.targetServiceLevel !== "number" ||
    typeof value.riskMode !== "string" ||
    value.status !== "queued" ||
    !Array.isArray(value.uploads)
  ) {
    throw new Error("Invalid queued run payload.");
  }

  return value as QueuedRunPacket;
}
