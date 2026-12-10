import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { claimMessage } from "@/lib/admin/admin-access";

export const Route = createFileRoute("/admin-invite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Administrator invitation — DealerIQ" },
      { name: "description", content: "Create or sign in to the invited account and accept a DealerIQ platform administrator invitation." },
      { property: "og:title", content: "Administrator invitation — DealerIQ" },
      { property: "og:description", content: "Accept an email-bound DealerIQ administrator invitation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Claim,
});

function Claim() {
  const { token } = Route.useParams();
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const preview = useQuery({
    queryKey: ["platform-admin-invite", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("platform_admin_invite_preview", { _token: token });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });

  async function accept() {
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase.rpc("platform_admin_claim", { _token: token });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    const status = (data as { status: string }).status;
    setMsg(claimMessage(status));
    if (status === "granted") {
      setOk(true);
      await qc.invalidateQueries();
    }
  }

  const invite = preview.data;
  const wrongAccount = !!user && !!invite && user.email?.toLowerCase() !== invite.email.toLowerCase();
  const authSearch = { next: `/admin-invite/${token}`, email: invite?.email, mode: "signup" as const };

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border bg-card p-8 shadow-card">
        <h1 className="text-2xl font-semibold">Administrator invitation</h1>
        {loading || preview.isPending ? (
          <p className="mt-4 text-sm text-muted-foreground" role="status">Loading invitation…</p>
        ) : preview.isError || !invite ? (
          <p className="mt-4 text-sm" role="alert">This invitation link isn't valid. Ask the platform owner for a new invitation.</p>
        ) : ok ? (
          <>
            {msg && <p role="status" className="mt-4 rounded border p-3 text-sm">{msg}</p>}
            <Button asChild className="mt-6 w-full"><Link to="/super-admin/admins">Open Administrator Access</Link></Button>
          </>
        ) : invite.accepted ? (
          <p className="mt-4 text-sm">This invitation has already been used.</p>
        ) : invite.revoked ? (
          <p className="mt-4 text-sm">This invitation was cancelled. Ask the platform owner for a new one.</p>
        ) : invite.expired ? (
          <p className="mt-4 text-sm">This invitation has expired. Ask the platform owner for a new one.</p>
        ) : (
          <>
            <p className="mt-3 text-sm text-muted-foreground">This invitation is for <strong>{invite.email}</strong>. It only works after that exact email is verified.</p>
            {msg && <p role="status" className="mt-4 rounded border p-3 text-sm">{msg}</p>}
            {wrongAccount ? (
              <div className="mt-6 space-y-3 rounded-md border border-warning bg-warning/10 p-3 text-sm" role="alert">
                <p>You're signed in as <strong>{user?.email}</strong>. Sign out and use {invite.email} instead.</p>
                <Button variant="outline" className="w-full" onClick={async () => { qc.clear(); setMsg(null); await supabase.auth.signOut(); }}>Sign out and use the invited email</Button>
              </div>
            ) : user ? (
              <>
                <p className="mt-4 text-sm text-muted-foreground">Signed in as <strong>{user.email}</strong>.</p>
                <Button className="mt-6 w-full" disabled={busy} onClick={() => void accept()}>{busy ? "Accepting…" : "Accept invitation"}</Button>
              </>
            ) : (
              <div className="mt-6 space-y-3">
                <Button asChild className="w-full"><Link to="/auth" search={authSearch}>Create the invited account</Link></Button>
                <Button asChild variant="outline" className="w-full"><Link to="/auth" search={{ ...authSearch, mode: "signin" }}>Sign in with the invited email</Link></Button>
                <p className="text-xs text-muted-foreground">New accounts must verify their email, then return to this same link and select Accept invitation.</p>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
