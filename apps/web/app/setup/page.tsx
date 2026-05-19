import type { Metadata } from "next";
import Link from "next/link";

import { AuthWorkspaceShell } from "@/components/auth-workspace-shell";
import { OrganizationSetupForm } from "@/components/organization-setup-form";
import { buildFallbackOrganizationIdentity } from "@/lib/organization-context";
import { requireVerifiedAuthSession } from "@/lib/auth-session";
import { appBranding } from "@stow/shared";

export const metadata: Metadata = {
  title: "Organization setup",
};

export default async function SetupPage() {
  const authSession = await requireVerifiedAuthSession("/setup");
  const initialIdentity = authSession
    ? {
        userEmail:
          authSession.user.email ?? buildFallbackOrganizationIdentity().userEmail,
        userId: authSession.user.id,
      }
    : buildFallbackOrganizationIdentity();

  return (
    <AuthWorkspaceShell
      context={
        <div className="space-y-8">
          <div>
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              {appBranding.productName}
            </p>
            <h1 className="mt-4 max-w-[14ch] text-[2.2rem] font-semibold tracking-tight text-balance text-[color:var(--rail-ink)]">
              Create the workspace the team will queue runs from.
            </h1>
            <p className="mt-4 max-w-[44ch] text-sm leading-7 text-pretty text-[color:var(--rail-ink-soft)]">
              Runs, exports, and the buyer history stay attached to this workspace so the next
              order starts from context instead of memory.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/8 pt-5">
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              What stays here
            </p>
            <ul className="space-y-3 text-sm leading-6 text-[color:var(--rail-ink-soft)]">
              <li>Every supplier run and its decision history.</li>
              <li>The buyer identity attached to each queued order.</li>
              <li>The exports the team hands off to purchasing.</li>
            </ul>
          </div>
        </div>
      }
    >
      <div className="mx-auto max-w-xs px-4 py-4 sm:max-w-sm sm:px-0 lg:mx-0 lg:max-w-[28rem] lg:py-0">
        <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--sage-deep)] lg:hidden">
          {appBranding.productName}
        </p>
        <p className="mt-0 text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--ink-soft)] lg:mt-0">
          Setup
        </p>
        <h2 className="mt-3 text-[2rem] font-semibold tracking-tight text-balance text-[color:var(--ink)] sm:text-[2.125rem]">
          Create the workspace.
        </h2>
        <p className="mt-3 text-base leading-7 text-pretty text-[color:var(--ink-soft)] sm:text-sm sm:leading-6">
          Name it once. Future runs, exports, and buyer history will stay attached to it.
        </p>
      </div>

      <div className="mx-auto mt-6 max-w-xs rounded-[18px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_10px_24px_rgba(12,20,28,0.04)] sm:max-w-sm sm:p-5 lg:mx-0 lg:mt-8 lg:max-w-[28rem] lg:shadow-none">
        <OrganizationSetupForm initialIdentity={initialIdentity} />
      </div>

      <Link
        href="/sign-in"
        className="mx-auto mt-6 inline-flex max-w-xs px-4 text-sm font-medium text-[color:var(--dock)] underline decoration-[rgba(20,56,72,0.24)] underline-offset-4 sm:max-w-sm sm:px-0 lg:mx-0 lg:mt-8 lg:max-w-[28rem] lg:px-0"
      >
        Back to sign in
      </Link>
    </AuthWorkspaceShell>
  );
}
