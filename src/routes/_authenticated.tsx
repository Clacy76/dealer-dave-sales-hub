import { createFileRoute, Outlet, redirect, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { isSalesNext } from "@/lib/sales/login";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { next: location.href } });
  },
  component: AuthGate,
});

export function AuthGate() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Signed out while inside the app (e.g. sign out button) -> back to sign-in.
  useEffect(() => {
    // The layout can remain mounted during navigation; do not erase auth's search on arrival.
    if (!loading && !user && pathname !== "/auth") navigate({ to: "/auth", search: isSalesNext(pathname) ? { next: "/sales" } : {}, replace: true });
  }, [loading, user, navigate, pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground" role="status">
        Loading your workspace…
      </div>
    );
  }
  return <Outlet />;
}
