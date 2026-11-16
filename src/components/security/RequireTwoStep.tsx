import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type State = { level: "loading" } | { level: "aal2" } | { level: "challenge"; factorId: string } | { level: "enroll" };

/** Platform administration requires a two-step (authenticator app) session; the database enforces the same rule. */
export function RequireTwoStep({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [s, setS] = useState<State>({ level: "loading" });
  const [qr, setQr] = useState<{ id: string; svg: string; secret: string } | null>(null);
  const [code, setCode] = useState(""); const [busy, setBusy] = useState(false);

  async function refresh() {
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.currentLevel === "aal2") { setS({ level: "aal2" }); return; }
    const { data: u } = await supabase.auth.getUser();
    const role = u.user ? await supabase.from("user_roles").select("role").eq("user_id", u.user.id).eq("role", "platform_admin").maybeSingle() : null;
    if (!role?.data) { setS({ level: "aal2" }); return; } // non-admins see the page's own denial
    const f = await supabase.auth.mfa.listFactors();
    const totp = f.data?.totp?.find((x) => x.status === "verified");
    setS(totp ? { level: "challenge", factorId: totp.id } : { level: "enroll" });
  }
  useEffect(() => { void refresh(); }, []);

  async function startEnroll() {
    setBusy(true);
    const old = await supabase.auth.mfa.listFactors();
    for (const f of old.data?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const r = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `DealerIQ ${new Date().toISOString().slice(0, 10)}` });
    setBusy(false);
    if (r.error) { toast.error("Couldn't start two-step setup. Try again."); return; }
    setQr({ id: r.data.id, svg: r.data.totp.qr_code, secret: r.data.totp.secret });
  }
  async function verify(factorId: string) {
    if (!/^\d{6}$/.test(code)) { toast.error("Enter the 6-digit code from your authenticator app."); return; }
    setBusy(true);
    const r = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (r.error) { toast.error("That code didn't work. Wait for a new code and try again."); return; }
    setCode(""); setQr(null); await qc.invalidateQueries(); await refresh();
  }

  if (s.level === "aal2") return <>{children}</>;
  if (s.level === "loading") return <p className="p-10" role="status">Checking two-step verification…</p>;
  const factorId = s.level === "challenge" ? s.factorId : qr?.id;
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border bg-card p-6 shadow-card">
        <ShieldCheck className="size-8 text-primary" />
        <h1 className="mt-3 text-2xl font-bold">Two-step verification required</h1>
        <p className="mt-2 text-sm text-muted-foreground">Super admin pages need a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) each time you sign in.</p>
        {s.level === "enroll" && !qr && <Button className="mt-5" disabled={busy} onClick={startEnroll}>Set up authenticator app</Button>}
        {qr && (
          <div className="mt-5 space-y-3">
            <p className="text-sm">1. Scan this with your authenticator app.</p>
            <img src={qr.svg} alt="Authenticator setup QR code" className="mx-auto size-44 rounded bg-background p-2" />
            <p className="break-all text-xs text-muted-foreground">Can't scan? Enter this key: {qr.secret}</p>
            <p className="text-sm">2. Enter the 6-digit code it shows.</p>
          </div>
        )}
        {factorId && (
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void verify(factorId); }}>
            <Input aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" />
            <Button type="submit" disabled={busy}>Verify</Button>
          </form>
        )}
      </div>
    </div>
  );
}
