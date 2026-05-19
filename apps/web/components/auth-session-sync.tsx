"use client";

import { useEffect } from "react";

import { syncBrowserSessionArtifacts } from "@/lib/auth-shared";
import { createSupabaseBrowserClient, hasSupabaseEnv } from "@/lib/supabase";

export function AuthSessionSync() {
  useEffect(() => {
    if (!hasSupabaseEnv) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    let isActive = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!isActive) {
        return;
      }

      syncBrowserSessionArtifacts(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncBrowserSessionArtifacts(session);
    });

    return () => {
      isActive = false;
      subscription.unsubscribe();
    };
  }, []);

  return null;
}
