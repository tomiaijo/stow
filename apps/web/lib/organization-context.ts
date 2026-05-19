import { defaultUserEmail, defaultUserId } from "@/lib/run-persistence";

export type OrganizationContext = {
  orgId: string;
  orgName: string;
  userEmail: string;
  userId: string;
};

export type OrganizationContextStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

export const organizationContextStorageKey = "stow.organization-context.v1";
export const organizationContextChangedEvent = "stow:organization-context-changed";

export function readOrganizationContext(
  storage: OrganizationContextStorage | null = getBrowserStorage(),
): OrganizationContext | null {
  if (!storage) {
    return null;
  }

  const rawValue = storage.getItem(organizationContextStorageKey);
  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<OrganizationContext>;
    if (
      typeof parsed.orgId !== "string" ||
      typeof parsed.orgName !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.userEmail !== "string"
    ) {
      return null;
    }

    return parsed as OrganizationContext;
  } catch {
    return null;
  }
}

export function persistOrganizationContext(
  context: OrganizationContext,
  storage: OrganizationContextStorage | null = getBrowserStorage(),
): OrganizationContext {
  if (!storage) {
    throw new Error("Organization context storage is unavailable in this environment.");
  }

  storage.setItem(organizationContextStorageKey, JSON.stringify(context));
  notifyContextChanged();
  return context;
}

export function clearOrganizationContext(
  storage: OrganizationContextStorage | null = getBrowserStorage(),
): void {
  if (!storage) {
    return;
  }

  storage.removeItem(organizationContextStorageKey);
  notifyContextChanged();
}

export function buildFallbackOrganizationIdentity(
  overrides?: Partial<Pick<OrganizationContext, "userEmail" | "userId">>,
): Pick<OrganizationContext, "userEmail" | "userId"> {
  return {
    userEmail: overrides?.userEmail ?? defaultUserEmail,
    userId: overrides?.userId ?? defaultUserId,
  };
}

function notifyContextChanged() {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new Event(organizationContextChangedEvent));
}

function getBrowserStorage(): OrganizationContextStorage | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage;
}
