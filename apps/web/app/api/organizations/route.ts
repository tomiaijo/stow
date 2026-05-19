import { NextResponse } from "next/server";

import { getVerifiedAuthSession } from "@/lib/auth-session";
import {
  createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";

type SupabaseInsertResult<TData> = PromiseLike<{
  data: TData;
  error: { message: string } | null;
}>;

type OrganizationsClient = {
  from(table: "organizations"): {
    insert(values: { id: string; name: string }): SupabaseInsertResult<null>;
  };
  from(table: "organization_members"): {
    insert(values: { org_id: string; role: "owner"; user_id: string }): SupabaseInsertResult<null>;
  };
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<{
      name: string;
    }>;
    const name = body.name?.trim();

    if (!name) {
      return NextResponse.json({ error: "Organization name is required." }, { status: 400 });
    }

    if (!hasSupabaseEnv) {
      return NextResponse.json({
        mode: "local" as const,
        orgId: crypto.randomUUID(),
        orgName: name,
        userEmail: "ops@northridge.example",
        userId: "11111111-1111-1111-1111-111111111111",
      });
    }

    const authSession = await getVerifiedAuthSession();
    if (!authSession) {
      return NextResponse.json({ error: "Sign in to create an organization." }, { status: 401 });
    }

    const client = createSupabaseAuthenticatedServerClient(
      authSession.accessToken,
    ) as unknown as OrganizationsClient;
    const organizationId = crypto.randomUUID();
    const { error: organizationError } = await client
      .from("organizations")
      .insert({ id: organizationId, name });

    if (organizationError) {
      throw new Error(organizationError.message);
    }

    const { error: membershipError } = await client.from("organization_members").insert({
      org_id: organizationId,
      role: "owner",
      user_id: authSession.user.id,
    });

    if (membershipError) {
      throw new Error(membershipError.message);
    }

    return NextResponse.json({
      mode: "supabase" as const,
      orgId: organizationId,
      orgName: name,
      userEmail: authSession.user.email ?? "planner@example.com",
      userId: authSession.user.id,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to create the organization.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
