import { useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PolicyLinks } from "@/components/legal/PolicyLinks";
import { GARAGE_COPY, type GarageLang } from "@/lib/garage/garage";

/** The same typed email-code sign-in the QR pages already use, on the same page. It creates no dealership lead and shares nothing with a store. */
export function GarageVerify({ lang, pendingTitle }: { lang: GarageLang; pendingTitle?: string | null }) {
  const T = GARAGE_COPY[lang];
  const [email, setEmail] = useState(""), [sent, setSent] = useState(false), [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function sendCode(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const { error: authError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}` } });
    setBusy(false);
    if (authError) return setError(T.errEmail);
    setSent(true);
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,10}$/.test(token)) return setError(T.errCodeFormat);
    setBusy(true);
    const { error: authError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    setBusy(false);
    if (authError) setError(T.errCode);
  }
  return <div lang={lang} className="space-y-3">
    <p className="text-sm text-muted-foreground">{T.verifyBody}</p>
    {pendingTitle && <p className="rounded-md border border-border bg-muted/50 p-2 text-sm font-medium">{T.verifyPending(pendingTitle)}</p>}
    {!sent ? <form onSubmit={sendCode} className="space-y-3">
      <label className="block text-sm font-medium">{T.email}<Input className="mt-1 h-11" type="email" autoComplete="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <Button type="submit" className="min-h-12 w-full" disabled={busy}><Mail className="size-4" />{busy ? T.sending : T.send}</Button>
    </form> : <form onSubmit={confirm} className="space-y-3">
      <p role="status" className="text-sm">{T.sentTo(email.trim())}</p>
      <label className="block text-sm font-medium">{T.code}<Input className="mt-1 h-11 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <Button type="submit" className="min-h-12 w-full" disabled={busy}><ShieldCheck className="size-4" />{busy ? T.verifying : T.verify}</Button>
      <Button type="button" variant="link" className="w-full text-sm" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); }}>{T.newCode}</Button>
    </form>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <PolicyLinks />
  </div>;
}
