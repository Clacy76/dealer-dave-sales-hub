import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => pageMeta("Reset password — DealerIQ Platform", "Choose a new password for your DealerIQ account."),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === "PASSWORD_RECOVERY") setReady(true); });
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
    navigate({ to: "/app" });
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        {!ready ? (
          <p className="mt-2 text-sm text-muted-foreground" role="status">Open this page from the reset link in your email.</p>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-1.5"><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
            <div className="space-y-1.5"><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" /></div>
            {needsCode && <div className="space-y-1.5"><Label htmlFor="code">Authenticator code</Label><Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus /></div>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Update password"}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
