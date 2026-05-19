import type { Metadata } from "next";

import { AuthWorkspaceShell } from "@/components/auth-workspace-shell";
import { MagicLinkForm } from "@/components/magic-link-form";
import { sanitizeNextPath } from "@/lib/auth-shared";
import { appBranding } from "@stow/shared";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const nextPath = sanitizeNextPath(next);

  return (
    <AuthWorkspaceShell
      context={
        <div className="space-y-8">
          <div>
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              {appBranding.productName}
            </p>
            <h1 className="mt-4 max-w-[14ch] text-[2.2rem] font-semibold tracking-tight text-balance text-[color:var(--rail-ink)]">
              Keep every supplier run and export in one workspace.
            </h1>
            <p className="mt-4 max-w-[44ch] text-sm leading-7 text-pretty text-[color:var(--rail-ink-soft)]">
              Queue the order, keep the blocker visible, and hand off a clean export without
              losing the decision trail.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/8 pt-5">
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              Built for
            </p>
            <ul className="space-y-3 text-sm leading-6 text-[color:var(--rail-ink-soft)]">
              <li>Weekly replenishment and shortage triage for one supplier at a time.</li>
              <li>Sales, stock, item master, and optional inbound exports from the planning stack.</li>
              <li>Order decisions that need a clean trail from run to CSV export.</li>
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
          Access
        </p>
        <h2 className="mt-3 text-[2rem] font-semibold tracking-tight text-balance text-[color:var(--ink)] sm:text-[2.125rem]">
          Sign in with your work email.
        </h2>
        <p className="mt-3 text-base leading-7 text-pretty text-[color:var(--ink-soft)] sm:text-sm sm:leading-6">
          We send a link and a six-digit code in the same email. Use whichever is faster.
        </p>
      </div>

      <div className="mx-auto mt-6 max-w-xs rounded-[18px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] p-4 shadow-[0_10px_24px_rgba(12,20,28,0.04)] sm:max-w-sm sm:p-5 lg:mx-0 lg:mt-8 lg:max-w-[28rem] lg:shadow-none">
        <MagicLinkForm nextPath={nextPath} />
      </div>

      <p className="mx-auto mt-6 max-w-xs px-4 text-sm leading-6 text-[color:var(--ink-soft)] sm:max-w-sm sm:px-0 lg:mx-0 lg:mt-8 lg:max-w-[28rem] lg:px-0">
        After sign-in, you&apos;ll go to {nextPath === "/setup" ? "workspace setup" : nextPath}.
      </p>
    </AuthWorkspaceShell>
  );
}
