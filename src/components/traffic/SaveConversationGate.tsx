import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mail, ShieldCheck, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PolicyLinks } from "@/components/legal/PolicyLinks";
import { lotGuestAttach } from "@/lib/traffic/traffic.functions";
import { GUEST_COPY, type GuestLang } from "@/lib/traffic/guest-copy";
import { isPersonalizedAction } from "@/lib/traffic/traffic";
import { useGuestVisit } from "./GuestVisit";

export type GateReason = "limit" | "action" | "team";
/**
 * Inline on the chat page: first name, email code (the same sign-in the QR pages already use), optional phone and a
 * separate marketing choice. The chat and the pending question stay mounted behind it; saving attaches them once.
 */
export function SaveConversationGate({ lang, reason, pending, chatSecret, salespersonAsked, onSaved, onKeepBrowsing, onSalesperson }: {
  lang: GuestLang; reason: GateReason; pending: string | null; chatSecret: string | null; salespersonAsked: boolean; onSaved: () => void; onKeepBrowsing: () => void; onSalesperson: () => void;
}) {
  const visit = useGuestVisit();
  const attach = useServerFn(lotGuestAttach);
  const T = GUEST_COPY[lang];
  const [first, setFirst] = useState(""), [email, setEmail] = useState(""), [phone, setPhone] = useState(""), [share, setShare] = useState(false), [marketing, setMarketing] = useState(false);
  const [sent, setSent] = useState(false), [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  if (!visit) return null;
  const dealer = visit.dealer;

  async function sendCode(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!first.trim()) return setError(T.errName);
    if (!share) return setError(T.errShare);
    setBusy(true); visit?.track("save_started");
    const { error: authError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}`, data: { full_name: first.trim() } } });
    setBusy(false);
    if (authError) return setError(T.errEmail);
    setSent(true);
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,10}$/.test(token)) return setError(T.errCodeFormat);
    setBusy(true);
    try {
      const { error: authError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "email" });
      if (authError) throw new Error(T.errCode);
      const session = await visit!.ensureSession();
      if (session) await attach({ data: { session, chat: chatSecret, firstName: first.trim(), phone: phone.trim(), marketing, action: salespersonAsked || reason === "team" ? "salesperson" : pending && /test[- ]?drive|prueba de manejo/i.test(pending) ? "test_drive" : pending && isPersonalizedAction(pending) ? "price" : "none" } });
      onSaved();
    } catch (reasonError) { setError(reasonError instanceof Error ? reasonError.message : T.errCode); }
    finally { setBusy(false); }
  }

  return <section lang={lang} aria-labelledby="save-conversation-title" className="space-y-3 rounded-md border border-primary/50 bg-primary/5 p-4">
    <h3 id="save-conversation-title" className="flex items-center gap-2 font-display text-lg font-bold"><ShieldCheck className="size-5 shrink-0 text-primary" />{T.titleLimit}</h3>
    <p className="text-sm text-muted-foreground">{reason === "limit" ? T.bodyLimit : reason === "action" ? T.bodyAction : T.bodyTeam}</p>
    {pending && <p className="rounded-md border border-border bg-card p-2 text-xs"><span className="text-muted-foreground">{T.pending}</span> <span className="font-medium">“{pending}”</span></p>}
    {!sent ? <form onSubmit={sendCode} className="space-y-3">
      <label className="block text-sm font-medium">{T.first}<Input className="mt-1 h-11" autoComplete="given-name" required maxLength={80} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
      <label className="block text-sm font-medium">{T.email}<Input className="mt-1 h-11" type="email" autoComplete="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="block text-sm font-medium">{T.phone}<Input className="mt-1 h-11" type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={share} onChange={(e) => setShare(e.target.checked)} />{T.share(dealer)}</label>
      <label className="flex items-start gap-2 text-sm text-muted-foreground"><input type="checkbox" className="mt-1" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />{T.marketing(dealer)}</label>
      <Button type="submit" className="min-h-12 w-full" disabled={busy}><Mail className="size-4" />{busy ? T.sending : T.send}</Button>
    </form> : <form onSubmit={confirm} className="space-y-3">
      <p role="status" className="text-sm">{T.sentTo(email.trim())}</p>
      <label className="block text-sm font-medium">{T.code}<Input className="mt-1 h-11 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <Button type="submit" className="min-h-12 w-full" disabled={busy}><ShieldCheck className="size-4" />{busy ? T.verifying : T.verify}</Button>
      <Button type="button" variant="link" className="w-full text-sm" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); }}>{T.newCode}</Button>
    </form>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="grid gap-2 sm:grid-cols-2">
      <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onKeepBrowsing}>{T.keep}</Button>
      <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={busy || salespersonAsked} onClick={onSalesperson}><UserRound className="size-4 shrink-0" />{T.salesperson}</Button>
    </div>
    {salespersonAsked && <p role="status" className="text-sm font-medium">{T.salespersonSent}</p>}
    <PolicyLinks />
  </section>;
}
