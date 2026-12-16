import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { clearCacheOnIdentityChange } from "./auth-cache";
import { clearAllViewpoints } from "./workspace-viewpoint";

type AuthState = { session: Session | null; user: User | null; loading: boolean };
const AuthContext = createContext<AuthState>({ session: null, user: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, user: null, loading: true });
  const queryClient = useQueryClient();
  const principal = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let observedEvent = false;
    const apply = (session: Session | null) => {
      if (!active) return;
      const next = session?.user.id ?? null;
      clearCacheOnIdentityChange(queryClient, principal.current, next);
      // Sign-out or a different account forgets every saved dealership viewpoint; first load of the same person keeps it.
      if (principal.current !== null && principal.current !== next) clearAllViewpoints();
      principal.current = next;
      setState({ session, user: session?.user ?? null, loading: false });
    };
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      observedEvent = true;
      apply(session);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!observedEvent) apply(session);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [queryClient]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
