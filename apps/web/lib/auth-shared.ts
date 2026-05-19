import type { Session } from "@supabase/supabase-js";

import { clearOrganizationContext, readOrganizationContext } from "@/lib/organization-context";

export const authAccessTokenCookieName = "stow.access-token";

export function buildSignInPath(nextPath: string): string {
  return `/sign-in?next=${encodeURIComponent(sanitizeNextPath(nextPath))}`;
}

export function sanitizeNextPath(value?: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/setup";
  }

  return value;
}

export function resolveAppOrigin(browserOrigin?: string | null): string {
  const configuredOrigin = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (configuredOrigin) {
    return configuredOrigin;
  }

  const fallbackOrigin = normalizeOrigin(browserOrigin);
  if (fallbackOrigin) {
    return fallbackOrigin;
  }

  return "http://localhost:3100";
}

export function syncBrowserSessionArtifacts(session: Session | null): void {
  if (typeof document === "undefined") {
    return;
  }

  if (!session?.access_token) {
    document.cookie = `${authAccessTokenCookieName}=; Path=/; Max-Age=0; SameSite=Lax`;
    clearOrganizationContext();
    return;
  }

  document.cookie = `${authAccessTokenCookieName}=${encodeURIComponent(session.access_token)}; Path=/; SameSite=Lax`;

  const existingOrganizationContext = readOrganizationContext();
  if (existingOrganizationContext && existingOrganizationContext.userId !== session.user.id) {
    clearOrganizationContext();
  }
}

function normalizeOrigin(value?: string | null): string | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}
