import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, MicOff, Send, Volume2, VolumeX, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { useDictation } from "@/components/assistant/useDictation";
import { qrTestAccess } from "@/lib/qr/vehicle-public.functions";
import { startDaveSession, daveTurn, setDaveLanguage, daveSessionView } from "@/lib/dave/agent.functions";

type Msg = { role: "dave" | "you"; body: string };
const LOCALE = { en: "en-US", es: "es-US" } as const;

/** Staff-only TEST MODE on the real QR page. Uses the Dave sandbox: [TEST] records only, no outreach (dispatch gate stays off). */
export function DaveTestPanel({ token }: { token: string }) {
  const { user, loading } = useAuth();
  const access = useServerFn(qrTestAccess), start = useServerFn(startDaveSession), turn = useServerFn(daveTurn), setLang = useServerFn(setDaveLanguage), view = useServerFn(daveSessionView);
  const [acc, setAcc] = useState<null | false | { vehicleId: string; dealershipId: string; versionId: string | null }>(null);
  const [lang, setLangState] = useState<"en" | "es">("en");
  const [session, setSession] = useState<string | null>(null), [msgs, setMsgs] = useState<Msg[]>([]), [text, setText] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [speak, setSpeak] = useState(false), [ttsOk, setTtsOk] = useState(false), [done, setDone] = useState("");
  const mic = useDictation(setText);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setTtsOk(typeof window !== "undefined" && "speechSynthesis" in window); return () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }; }, []);
  useEffect(() => { if (loading) return; if (!user) { setAcc(false); return; } access({ data: { token } }).then((r) => setAcc(r ?? false)).catch(() => setAcc(false)); }, [user, loading, token]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "nearest" }); }, [msgs]);

  function say(t: string) { if (!speak || !ttsOk) return; const u = new SpeechSynthesisUtterance(t); u.lang = LOCALE[lang]; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); }
  async function begin() {
    if (!acc) return; setBusy(true); setErr("");
    try { const r = await start({ data: { dealershipId: acc.dealershipId, vehicleId: acc.vehicleId, versionId: acc.versionId, language: lang } }); setSession(r.sessionId); setMsgs([]); setDone("");
      const v = await view({ data: { sessionId: r.sessionId } });
      const first = v.messages.filter((m: any) => m.role === "dave").map((m: any) => ({ role: "dave" as const, body: m.body })); setMsgs(first); if (first[0]) say(first[0].body);
    } catch (e) { setErr(e instanceof Error ? e.message : "D.A.I.V.E. couldn't start. Try again."); } finally { setBusy(false); }
  }
  async function send() {
    const m = text.trim(); if (!m || !session || busy) return; mic.stop(); setBusy(true); setErr(""); setMsgs((x) => [...x, { role: "you", body: m }]); setText("");
    try { const r = await turn({ data: { sessionId: session, message: m, createTestLead: true } }); setMsgs((x) => [...x, { role: "dave", body: r.reply }]); say(r.reply);
      if (r.language === "en" || r.language === "es") setLangState(r.language);
      if (r.handoff) setDone(r.handoff.customerId ? `Handed off: a [TEST] lead and conversation were created for the sales team${r.handoff.enrolled ? "; follow-up was scheduled but sending is switched off" : ""}. No message was sent to anyone.` : "Handoff finished without creating a lead.");
    } catch (e) { setErr(e instanceof Error ? e.message : "D.A.I.V.E. couldn't answer. Your message wasn't lost—try again."); setText(m); } finally { setBusy(false); }
  }
  async function changeLang(l: "en" | "es") { setLangState(l); if (session) await setLang({ data: { sessionId: session, language: l } }).catch(() => {}); }

  if (acc === null) return <p role="status" className="mt-5 text-sm text-muted-foreground">Checking access…</p>;
  if (!acc) return <p className="mt-5 text-sm text-muted-foreground">Customer conversation and follow-up are paused pending security and owner review. No contact information is collected here.</p>;
  const es = lang === "es";
  return <div className="mt-5 space-y-3">
    <p className="flex items-center gap-2 rounded-md border border-warning bg-warning/10 p-2 text-xs font-bold"><FlaskConical className="size-4" />STAFF TEST MODE · Real vehicle data · Leads are labeled [TEST] · No texts or emails are sent</p>
    <div className="flex flex-wrap items-center gap-2"><label className="text-sm">Language <select aria-label="Conversation language" className="ml-1 rounded-md border border-input bg-background px-2 py-1 text-sm" value={lang} onChange={(e) => changeLang(e.target.value as "en" | "es")}><option value="en">English</option><option value="es">Español</option></select></label>
      <Button type="button" variant="outline" size="sm" disabled={!ttsOk} onClick={() => { setSpeak((s) => !s); window.speechSynthesis?.cancel(); }} aria-pressed={speak}>{speak ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}{!ttsOk ? "Voice replies not supported" : speak ? "Voice replies on" : "Voice replies off"}</Button></div>
    {!session ? <Button className="w-full" disabled={busy} onClick={begin}>{busy ? "Starting…" : es ? "Hablar con D.A.I.V.E. (prueba)" : "Start test conversation with D.A.I.V.E."}</Button> : <>
      <div aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto">{msgs.map((m, i) => <div key={i} className={`rounded-md p-3 text-sm ${m.role === "dave" ? "border border-border bg-card" : "ml-6 bg-primary/10"}`}><p className="mb-1 text-xs font-bold text-primary">{m.role === "dave" ? "D.A.I.V.E." : es ? "Usted" : "You"}</p><p>{m.body}</p></div>)}{busy && <p role="status" className="text-xs text-muted-foreground">D.A.I.V.E. is typing…</p>}<div ref={endRef} /></div>
      {done ? <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{done}</p> : <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Input aria-label="Message D.A.I.V.E." placeholder={es ? "Pregunte sobre este vehículo…" : "Ask about this vehicle, trade-in or a test drive…"} maxLength={1000} value={mic.interim ? `${text} ${mic.interim}` : text} onChange={(e) => setText(e.target.value)} />
        <Button type="button" size="icon" variant={mic.listening ? "default" : "outline"} aria-label={mic.listening ? "Stop microphone" : "Speak your message"} disabled={!mic.supported} onClick={() => (mic.listening ? mic.stop() : mic.start(text, LOCALE[lang]))}>{mic.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}</Button>
        <Button type="submit" size="icon" aria-label="Send message" disabled={busy || !text.trim()}><Send className="size-4" /></Button></form>}
      {done && <Button variant="outline" className="w-full" onClick={begin}>Start a new test</Button>}
    </>}
    <p className="text-xs text-muted-foreground">{mic.supported ? "Tap the microphone and allow access when your browser asks. Speech is converted to text by your browser; you can always type instead." : "Voice input isn't supported in this browser. Please type."}</p>
    {mic.error && <p role="alert" className="text-xs text-destructive">{mic.error}</p>}
    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
    <p className="text-xs text-muted-foreground">D.A.I.V.E. is an AI assistant. Prices, availability, trade values, rates and approvals are confirmed only by dealership staff in writing. D.A.I.V.E. does not approve credit or set interest rates.</p>
  </div>;
}
