import { Suspense } from "react";
import type { Metadata } from "next";

import { AuthWorkspaceShell } from "@/components/auth-workspace-shell";
import { AuthCallbackClient } from "@/components/auth-callback-client";

export const metadata: Metadata = {
  title: "Auth callback",
};

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <AuthWorkspaceShell
          context={
            <div>
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.28em] text-[color:var(--sage-deep)]">
                Magic link
              </p>
              <h1 className="mt-4 max-w-[12ch] font-display text-[clamp(2.1rem,4vw,3rem)] leading-[1.03] tracking-[-0.05em] text-[color:var(--ink)]">
                Finishing the sign-in handoff.
              </h1>
              <p className="mt-4 max-w-[44ch] text-base leading-7 text-[color:var(--ink-soft)]">
                We&apos;re checking the session and sending you back to the supplier desk.
              </p>
            </div>
          }
        >
          <div className="mx-auto max-w-xs px-4 py-4 sm:max-w-sm sm:px-0 lg:mx-0 lg:max-w-[30rem] lg:py-0">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.26em] text-[color:var(--ink-soft)]">
              Auth callback
            </p>
            <h2 className="mt-3 text-[2rem] font-semibold tracking-tight text-balance text-[color:var(--ink)] sm:text-[2.125rem]">
              Completing your sign-in
            </h2>
            <p className="mt-4 text-base leading-7 text-pretty text-[color:var(--ink-soft)] sm:text-sm sm:leading-6">
              Finishing sign-in...
            </p>
          </div>
        </AuthWorkspaceShell>
      }
    >
      <AuthCallbackClient />
    </Suspense>
  );
}
