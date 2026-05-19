import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { authAccessTokenCookieName, buildSignInPath } from "@/lib/auth-shared";
import {
  createSupabaseAuthenticatedServerClient,
  hasSupabaseEnv,
} from "@/lib/supabase";

type CookieStoreLike = {
  get(name: string): { value: string } | undefined;
};

export type VerifiedAuthSession = {
  accessToken: string;
  user: User;
};

export async function getVerifiedAuthSession(
  cookieStore?: CookieStoreLike | null,
): Promise<VerifiedAuthSession | null> {
  const resolvedCookieStore = cookieStore ?? (await readServerCookieStore());

  if (!hasSupabaseEnv || !resolvedCookieStore) {
    return null;
  }

  const accessToken = resolvedCookieStore.get(authAccessTokenCookieName)?.value;
  if (!accessToken) {
    return null;
  }

  try {
    const client = createSupabaseAuthenticatedServerClient(accessToken);
    const { data, error } = await client.auth.getUser(accessToken);

    if (error || !data.user) {
      return null;
    }

    return {
      accessToken,
      user: data.user,
    };
  } catch {
    return null;
  }
}

export async function requireVerifiedAuthSession(nextPath: string): Promise<VerifiedAuthSession | null> {
  if (!hasSupabaseEnv) {
    return null;
  }

  const session = await getVerifiedAuthSession();
  if (!session) {
    redirect(buildSignInPath(nextPath));
  }

  return session;
}

async function readServerCookieStore(): Promise<CookieStoreLike | null> {
  try {
    return await cookies();
  } catch {
    return null;
  }
}
