import { useServerFn } from "@tanstack/react-start";
import { requestPasswordReset } from "@/lib/auth/password-reset.functions";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { safeDashboardNext } from "@/lib/dashboard-navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  validateSearch: z.object({ next: z.string().optional() }),
  head: () => pageMeta("Reset password — DealerIQ Platform", "Choose a new password for your DealerIQ account."),
  component: ResetPassword,
});

export function ResetPassword() {
  const sendReset = useServerFn(requestPasswordReset);
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.has("error") || hash.has("error_code")) { setExpired(true); return; }
    if (hash.get("type") === "recovery") setReady(true);
    // Click-to-confirm redeems the token on /auth/confirm before this page loads, so
    // PASSWORD_RECOVERY may already have fired — treat an existing session as ready.
    void supabase.auth.getSession().then(({ data: { session } }) => { if (session) setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((e, session) => {
      if (e === "PASSWORD_RECOVERY" || (session && (e === "INITIAL_SESSION" || e === "SIGNED_IN"))) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password.length < 8) { toast.error("Use at least 8 characters."); return; }
    if (password !== String(f.get("confirm") ?? "")) { toast.error("Passwords don’t match."); return; }
    setBusy(true);
    // Accounts with an authenticator app must confirm a code before the password can change.
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      const code = String(f.get("code") ?? "").replace(/\s/g, "");
      if (!needsCode || !/^\d{6}$/.test(code)) { setNeedsCode(true); setBusy(false); toast.message("Enter the 6-digit code from your authenticator app."); return; }
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const factor = factors?.totp.find(x => x.status === "verified");
      if (!factor) { setBusy(false); toast.error("No authenticator app found for this account."); return; }
      const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      if (mfaError) { setBusy(false); toast.error("That code didn’t work. Try the current code."); return; }
    }
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Password updated.");
    navigate({ to: safeDashboardNext(next) ?? "/app", replace: true });
  }
  async function requestNew(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    let error: Error | null = null;
    try { await sendReset({ data: { email, origin: window.location.origin, next } }); } catch (e) { error = e instanceof Error ? e : new Error("Reset could not be requested."); }
    setBusy(false);
    if (error) toast.error(error.message); else toast.success("If that account exists, a new reset link is on its way.");
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        {!ready ? (
          <div className="mt-2 space-y-4">
            <p className="text-sm text-muted-foreground" role="status">{expired ? "This reset link has expired or has already been used. Request a new one below." : "Open the reset link in your email, or request a new one below."}</p>
            <form onSubmit={requestNew} className="space-y-3"><Label htmlFor="reset-email">Email</Label><Input id="reset-email" name="email" type="email" required autoComplete="email" /><Button type="submit" disabled={busy}>{busy ? "Requesting…" : "Request new reset link"}</Button></form>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-1.5"><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
            <div className="space-y-1.5"><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" /></div>
            {needsCode && <div className="space-y-1.5"><Label htmlFor="code">Authenticator code</Label><Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus /></div>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Update password"}</Button>
          </form>
        )}
        <Button asChild variant="link" className="mt-4 px-0"><Link to="/auth" search={next ? { next } : {}}>Back to sign in</Link></Button>
      </div>
    </main>
  );
}
