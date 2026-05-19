import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { NewRunWizard } from "@/components/new-run-wizard";
import {
  getActiveOrganizationContext,
  type ActiveOrganizationClient,
} from "@/lib/active-organization";
import { requireVerifiedAuthSession } from "@/lib/auth-session";
import {
  createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";

export const metadata: Metadata = {
  title: "New run",
};

export default async function NewRunPage() {
  const authSession = await requireVerifiedAuthSession("/runs/new");
  const activeOrganization =
    hasSupabaseEnv && authSession
      ? await getActiveOrganizationContext(
          createSupabaseAuthenticatedServerClient(
            authSession.accessToken,
          ) as unknown as ActiveOrganizationClient,
          authSession.user,
        )
      : null;

  if (hasSupabaseEnv && !activeOrganization) {
    redirect("/setup");
  }

  return (
    <AppShell active="new-run">
      <NewRunWizard initialOrganizationContext={activeOrganization} />
    </AppShell>
  );
}
