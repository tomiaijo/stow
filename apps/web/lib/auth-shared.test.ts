import { afterEach, describe, expect, it } from "vitest";

import { authAccessTokenCookieName, syncBrowserSessionArtifacts } from "./auth-shared";
import { organizationContextStorageKey } from "./organization-context";

describe("auth-shared", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.cookie = `${authAccessTokenCookieName}=; Path=/; Max-Age=0; SameSite=Lax`;
  });

  it("clears a stale organization context when a different user session is synced", () => {
    window.localStorage.setItem(
      organizationContextStorageKey,
      JSON.stringify({
        orgId: "00000000-0000-0000-0000-000000000001",
        orgName: "North Dock Supply",
        userEmail: "previous@example.com",
        userId: "11111111-1111-1111-1111-111111111111",
      }),
    );

    syncBrowserSessionArtifacts({
      access_token: "token-123",
      user: {
        id: "88888888-8888-8888-8888-888888888888",
      },
    } as never);

    expect(document.cookie).toContain(`${authAccessTokenCookieName}=token-123`);
    expect(window.localStorage.getItem(organizationContextStorageKey)).toBeNull();
  });
});
