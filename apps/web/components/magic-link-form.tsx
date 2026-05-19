"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  resolveAppOrigin,
  sanitizeNextPath,
  syncBrowserSessionArtifacts,
} from "@/lib/auth-shared";
import { hasSupabaseEnv, createSupabaseBrowserClient } from "@/lib/supabase";

type MagicLinkFormProps = {
  nextPath?: string;
};

const controlClassName =
  "w-full rounded-[12px] border border-[color:var(--line-strong)] bg-[color:var(--control)] px-4 py-3 text-base text-[color:var(--ink)] outline-none transition focus:border-[color:var(--dock)] focus:ring-2 focus:ring-[rgba(20,56,72,0.14)] sm:text-sm";
const primaryButtonClassName =
  "inline-flex w-full items-center justify-center rounded-[12px] bg-[color:var(--dock)] px-5 py-3 text-sm font-semibold text-[color:var(--paper-strong)] transition hover:bg-[color:var(--dock-deep)] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto";
const secondaryButtonClassName =
  "mt-4 inline-flex w-full items-center justify-center rounded-[12px] border border-[color:var(--line-strong)] bg-[rgba(255,253,250,0.7)] px-5 py-3 text-sm font-semibold text-[color:var(--ink)] transition hover:bg-[color:var(--panel-subtle)] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto";

export function MagicLinkForm({ nextPath = "/setup" }: MagicLinkFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("ops@northridge.example");
  const [emailCode, setEmailCode] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [message, setMessage] = useState(
    hasSupabaseEnv
      ? "Enter your work email. We send a sign-in link and a six-digit code."
      : "Sign-in is not available in this environment yet."
  );

  async function submit() {
    if (!hasSupabaseEnv) {
      setMessage("Sign-in is not available in this environment yet.");
      return;
    }

    setIsSending(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const callbackPath = sanitizeNextPath(nextPath);
      const appOrigin = resolveAppOrigin(window.location.origin);
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${appOrigin}/auth/callback?next=${encodeURIComponent(callbackPath)}`,
        },
      });

      setMessage(
        error
          ? error.message
          : `Check ${email} for the sign-in link and six-digit code.`,
      );
    } finally {
      setIsSending(false);
    }
  }

  async function verifyCode() {
    if (!hasSupabaseEnv) {
      setMessage("Sign-in is not available in this environment yet.");
      return;
    }

    if (!email.trim() || !emailCode.trim()) {
      setMessage("Enter your work email and the six-digit code.");
      return;
    }

    setIsVerifying(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: emailCode.trim(),
        type: "email",
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      if (!data.session) {
        setMessage("The code was accepted, but the session did not finish. Try the email link.");
        return;
      }

      syncBrowserSessionArtifacts(data.session);
      router.replace(sanitizeNextPath(nextPath));
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <label htmlFor="email" className="text-sm font-medium text-[color:var(--ink)]">
          Work email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={controlClassName}
        />
      </div>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={isSending}
        className={primaryButtonClassName}
      >
        {isSending ? "Sending sign-in email..." : "Send sign-in email"}
      </button>

      <div className="rounded-[18px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] p-4 sm:p-5">
        <div className="space-y-2">
          <label htmlFor="email-code" className="text-sm font-medium text-[color:var(--ink)]">
            Email code
          </label>
          <input
            id="email-code"
            inputMode="numeric"
            pattern="[0-9]*"
            value={emailCode}
            onChange={(event) => setEmailCode(event.target.value)}
            className={`${controlClassName} tracking-[0.18em]`}
          />
        </div>

        <button
          type="button"
          onClick={() => void verifyCode()}
          disabled={isVerifying}
          className={secondaryButtonClassName}
        >
          {isVerifying ? "Checking code..." : "Use code"}
        </button>
      </div>

      <p className="break-words text-sm leading-6 text-[color:var(--ink-soft)]">{message}</p>
    </div>
  );
}
