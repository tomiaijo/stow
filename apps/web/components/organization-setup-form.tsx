"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  buildFallbackOrganizationIdentity,
  clearOrganizationContext,
  persistOrganizationContext,
} from "@/lib/organization-context";
import { hasSupabaseEnv } from "@/lib/supabase";
import { Button, Input } from "@/components/ui/form-controls";

type SetupResponse = {
  mode: "local" | "supabase";
  orgId: string;
  orgName: string;
  userEmail: string;
  userId: string;
};

type OrganizationSetupFormProps = {
  initialIdentity?: Pick<SetupResponse, "userEmail" | "userId">;
};

export function OrganizationSetupForm({
  initialIdentity = buildFallbackOrganizationIdentity(),
}: OrganizationSetupFormProps) {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("North Ridge Trading");
  const [identity] = useState(initialIdentity);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(
    hasSupabaseEnv
      ? "Set the workspace name for this team."
      : "Set a practice workspace name in this browser.",
  );

  async function handleSubmit() {
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/organizations", {
        body: JSON.stringify({
          name: organizationName,
          userEmail: identity.userEmail,
          userId: identity.userId,
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      });

      const payload = (await response.json()) as Partial<SetupResponse> & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? `Organization setup failed with status ${response.status}.`);
      }

      if (
        typeof payload.orgId !== "string" ||
        typeof payload.orgName !== "string" ||
        typeof payload.userEmail !== "string" ||
        typeof payload.userId !== "string"
      ) {
        throw new Error("Organization setup returned an invalid response.");
      }

      if (payload.mode === "local") {
        persistOrganizationContext({
          orgId: payload.orgId,
          orgName: payload.orgName,
          userEmail: payload.userEmail,
          userId: payload.userId,
        });
      } else {
        clearOrganizationContext();
      }

      setMessage(
        payload.mode === "supabase"
          ? `${payload.orgName} is ready. You can queue the first run now.`
          : `${payload.orgName} is ready in this browser. You can queue a practice run now.`,
      );
      router.push("/runs");
    } catch (error) {
      const failureMessage =
        error instanceof Error ? error.message : "Unable to create the organization.";
      setMessage(failureMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <label
          htmlFor="organization-name"
          className="text-sm font-medium text-[color:var(--ink)]"
        >
          Organization name
        </label>
        <Input
          id="organization-name"
          value={organizationName}
          onChange={(event) => setOrganizationName(event.target.value)}
        />
      </div>

      <div className="rounded-[18px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] p-4 sm:p-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[color:var(--ink-soft)]">
          Signed-in buyer
        </p>
        <p className="mt-2 break-normal [overflow-wrap:anywhere] text-sm leading-6 text-[color:var(--ink)]">
          {identity.userEmail}
        </p>
        <p className="mt-1 text-xs leading-5 text-[color:var(--ink-soft)]">
          This buyer will be attached to queued runs in the workspace.
        </p>
      </div>

      <Button
        type="button"
        onClick={() => void handleSubmit()}
        disabled={isSubmitting || organizationName.trim().length === 0}
      >
        {isSubmitting ? "Creating workspace..." : "Create workspace"}
      </Button>

      <p className="break-words text-sm leading-6 text-[color:var(--ink-soft)]">{message}</p>
    </div>
  );
}
