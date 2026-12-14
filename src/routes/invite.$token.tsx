import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { isDealerManager } from "@/lib/team/roles";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/modules";
import { PolicyLinks } from "@/components/legal/PolicyLinks";

export const Route = createFileRoute("/invite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Join your dealership — DealerIQ Platform" },
      { name: "description", content: "Accept your invitation to a DealerIQ dealership workspace." },
      { property: "og:title", content: "Join your dealership — DealerIQ Platform" },
      { property: "og:description", content: "Accept a DealerIQ team invitation." },
    ],
  }),
  component: Invite,
});

function Invite() {
  const { token } = Route.useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const preview = useQuery({
    queryKey: ["invite", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("invitation_preview", { _token: token });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });

  async function accept() {
    setBusy(true);
    const { data, error } = await supabase.rpc("accept_invitation", { _token: token });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["memberships"] });
    toast.success("You've joined the dealership.");
    const did = data as string;
    if (inv && isDealerManager([inv.role])) navigate({ to: "/d/$dealershipId", params: { dealershipId: did } });
    else navigate({ to: "/c/$dealershipId/leads", params: { dealershipId: did } });
  }

  const inv = preview.data;
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border bg-card p-8 shadow-card">
        {preview.isLoading || loading ? (
          <p className="text-muted-foreground">Loading invitation…</p>
        ) : !inv ? (
          <p>This invitation link isn't valid.</p>
        ) : inv.accepted ? (
          <p>This invitation has already been used.</p>
        ) : inv.expired ? (
          <p>This invitation has expired. Ask your manager for a new one.</p>
        ) : (
          <>
            <h1 className="text-2xl font-bold">Join {inv.dealership_name}</h1>
            <p className="mt-2 text-muted-foreground">You've been invited as <strong>{ROLE_LABELS[inv.role]}</strong> ({inv.email}).</p>
            <PolicyLinks/>
            {user && user.email?.toLowerCase() !== inv.email.toLowerCase() ? (
              <div role="alert" className="mt-6 space-y-3 rounded-md border border-warning bg-warning/10 p-3 text-sm">
                <p>You're signed in as <strong>{user.email}</strong>, but this invitation is for <strong>{inv.email}</strong>.</p>
                <Button variant="outline" className="w-full" onClick={async () => { qc.clear(); await supabase.auth.signOut(); }}>Sign out and use {inv.email}</Button>
              </div>
            ) : user ? (
              <Button className="mt-6 w-full" onClick={accept} disabled={busy}>{busy ? "Joining…" : "Accept invitation"}</Button>
            ) : (
              <div className="mt-6 space-y-3">
                <Button asChild className="w-full">
                  <Link to="/auth" search={{ next: `/invite/${token}`, email: inv.email, mode: "signin" }}>Sign in to accept invitation</Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/auth" search={{ next: `/invite/${token}`, email: inv.email, mode: "signup" }}>First time? Create your account</Link>
                </Button>
                <p className="text-sm text-muted-foreground">Already verified your email? Sign in, then select Accept invitation. New accounts must confirm their email first; use only the newest confirmation email.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
