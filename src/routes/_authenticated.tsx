import { createFileRoute, Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthGate,
});

function AuthGate() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirected = useRef(false);

  useEffect(() => {
    if (loading || user || redirected.current) return;
    redirected.current = true;
    navigate({ to: "/auth", search: { next: location.href }, replace: true });
  }, [loading, user, navigate, location.href]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground" role="status">
        Loading your workspace…
      </div>
    );
  }
  return <Outlet />;
}
