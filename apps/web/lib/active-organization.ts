import { buildFallbackOrganizationIdentity, type OrganizationContext } from "@/lib/organization-context";

type SupabaseError = {
  message: string;
};

type SupabaseResult<TData> = PromiseLike<{
  data: TData;
  error: SupabaseError | null;
}>;

export type OrganizationMembershipRow = {
  created_at: string;
  org_id: string;
  organizations:
    | {
        id: string;
        name: string;
      }
    | Array<{
        id: string;
        name: string;
      }>
    | null;
};

export type ActiveOrganizationClient = {
  from(table: "organization_members"): {
    select(query: string): {
      eq(column: "user_id", value: string): {
        order(column: "created_at", options: { ascending: boolean }): {
          limit(count: number): SupabaseResult<OrganizationMembershipRow[] | null>;
        };
      };
    };
  };
};

export type ActiveOrganizationUser = {
  email?: string | null;
  id: string;
};

export async function getActiveOrganizationContext(
  client: ActiveOrganizationClient,
  user: ActiveOrganizationUser,
): Promise<OrganizationContext | null> {
  const { data, error } = await client
    .from("organization_members")
    .select("org_id, created_at, organizations(id, name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1);

  if (error) {
    throw new Error(error.message);
  }

  const membership = data?.[0];
  if (!membership) {
    return null;
  }

  const organization = Array.isArray(membership.organizations)
    ? membership.organizations[0]
    : membership.organizations;
  const orgId = organization?.id ?? membership.org_id;
  const orgName = organization?.name;

  if (!orgName) {
    return null;
  }

  return {
    orgId,
    orgName,
    userEmail: user.email ?? buildFallbackOrganizationIdentity({ userId: user.id }).userEmail,
    userId: user.id,
  };
}
