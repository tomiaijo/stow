"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthWorkspaceShell } from "@/components/auth-workspace-shell";
import {
  buildSignInPath,
  sanitizeNextPath,
  syncBrowserSessionArtifacts,
} from "@/lib/auth-shared";
import { createSupabaseBrowserClient, hasSupabaseEnv } from "@/lib/supabase";

export function AuthCallbackClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [message, setMessage] = useState(
    hasSupabaseEnv ? "Finishing sign-in..." : "Supabase auth is not configured.",
  );
  const nextPath = useMemo(
    () => sanitizeNextPath(searchParams.get("next")),
    [searchParams],
  );

  useEffect(() => {
    if (!hasSupabaseEnv) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    let isActive = true;
    let hasRedirected = false;

    async function finalizeSignIn() {
      const { data, error } = await supabase.auth.getSession();

      if (!isActive) {
        return;
      }

      if (error) {
        setMessage(error.message);
        return;
      }

      if (!data.session) {
        setMessage("No active session was found for this magic link.");
        router.replace(buildSignInPath(nextPath));
        return;
      }

      syncBrowserSessionArtifacts(data.session);
      hasRedirected = true;
      router.replace(nextPath);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isActive || hasRedirected || !session) {
        return;
      }

      syncBrowserSessionArtifacts(session);
      hasRedirected = true;
      router.replace(nextPath);
    });

    void finalizeSignIn();

    return () => {
      isActive = false;
      subscription.unsubscribe();
    };
  }, [nextPath, router]);

  return (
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
            We&apos;re confirming the session and taking you back to the supplier desk.
          </p>
        </div>
      }
    >
      <div className="mx-auto max-w-xs px-4 py-4 sm:max-w-sm sm:px-0 lg:mx-0 lg:max-w-[30rem] lg:py-0">
        <p className="font-mono text-[0.6875rem] uppercase tracking-[0.26em] text-[color:var(--ink-soft)]">
          Auth callback
        </p>
        <h1 className="mt-3 text-[2rem] font-semibold tracking-tight text-balance text-[color:var(--ink)] sm:text-[2.125rem]">
          Completing your sign-in
        </h1>
        <p className="mt-4 text-base leading-7 text-pretty text-[color:var(--ink-soft)] sm:text-sm sm:leading-6">
          {message}
        </p>
      </div>
    </AuthWorkspaceShell>
  );
}
