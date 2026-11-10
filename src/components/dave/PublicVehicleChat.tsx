import { useEffect, useRef, useState } from "react";
import { useLiveVoice } from "./use-live-voice";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Mic, MicOff, Send, Volume2, VolumeX, UserRound, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDictation } from "@/components/assistant/useDictation";
import { PolicyLinks } from "@/components/legal/PolicyLinks";
import { vehicleChatStart, vehicleChatTurn, vehicleChatSubmit, type VehicleChatMsg } from "@/lib/dave/vehicle-chat.functions";
import { rememberChatSecret } from "@/lib/dave/vehicle-chat-storage";
import { daveSpeakChat } from "@/lib/dave/voice-tts.functions";
import { loadDaveVoice, DEFAULT_DAVE_VOICE, type DaveVoiceSettings } from "@/lib/dave/dave-voice";
import { useDaveSpeaker } from "@/components/dave/useDaveSpeaker";

const LOCALE = { en: "en-US", es: "es-US" } as const;
const T = {
  en: { start: "Talk to Dave", starting: "Connecting…", you: "You", ph: "Ask about this car, a trade-in or a test drive…", team: "Talk to the team", typing: "Dave is typing…",
    formTitle: "Share your details with the team", name: "Name", email: "Email", phone: "Phone", want: "I'd like", none: "Questions answered", td: "A test drive", appr: "A trade-in appraisal",
    when: "Preferred day/time (optional)", trade: "Your trade-in: year, make, model, miles (optional)", consent: "I agree to share my details and this conversation with the dealership team so they can contact me about this vehicle.",
    follow: "Dave may follow up with me only about the vehicles I asked about. No unrelated promotions.", send: "Send to the team", sent: "Sent! The team has your details and this conversation. Nobody has booked anything yet; a team member will confirm with you.",
    account: "Save your chat transcripts", accountBody: "Use your email to sign in and see this conversation anytime.", accountCta: "Get my transcripts" },
  es: { start: "Hablar con Dave", starting: "Conectando…", you: "Usted", ph: "Pregunte sobre este auto, su intercambio o una prueba de manejo…", team: "Hablar con el equipo", typing: "Dave está escribiendo…",
    formTitle: "Comparta sus datos con el equipo", name: "Nombre", email: "Correo", phone: "Teléfono", want: "Me gustaría", none: "Respuestas a mis preguntas", td: "Una prueba de manejo", appr: "Una tasación de mi intercambio",
    when: "Día/hora preferida (opcional)", trade: "Su intercambio: año, marca, modelo, millas (opcional)", consent: "Acepto compartir mis datos y esta conversación con el equipo del concesionario para que me contacten sobre este vehículo.",
    follow: "Dave puede darme seguimiento solo sobre los vehículos que pregunté. Sin promociones ajenas.", send: "Enviar al equipo", sent: "¡Enviado! El equipo tiene sus datos y esta conversación. Aún no se ha reservado nada; un miembro del equipo lo confirmará.",
    account: "Guarde sus conversaciones", accountBody: "Use su correo para iniciar sesión y ver esta conversación cuando quiera.", accountCta: "Ver mis conversaciones" },
};

/** Public customer chat on the vehicle QR page. Contact details are collected only by explicit submission. */
export function PublicVehicleChat({ token }: { token: string }) {
  const start = useServerFn(vehicleChatStart), turn = useServerFn(vehicleChatTurn), submit = useServerFn(vehicleChatSubmit);
  const [lang, setLang] = useState<"en" | "es">("en");
  const [secret, setSecret] = useState<string | null>(null), [msgs, setMsgs] = useState<VehicleChatMsg[]>([]), [text, setText] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [speak, setSpeak] = useState(true), [handsFree, setHandsFree] = useState(false);
  const [voice, setVoice] = useState<DaveVoiceSettings>(DEFAULT_DAVE_VOICE);
  const tts = useServerFn(daveSpeakChat);
  const speaker = useDaveSpeaker(voice, lang);
  const silence = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showForm, setShowForm] = useState(false), [sent, setSent] = useState(false), [email, setEmail] = useState("");
  const mic = useDictation(setText);
  // Live voice call — same GPT Live WebRTC architecture as Scout in DealerIQ Academy (streaming audio, server turn detection, barge-in).
  const live = useLiveVoice({
    prepareStart: async () => ({ accessToken: secret ?? "" }),
    onEvent: (e) => {
      if (e.type === "session.input_transcript.delta" && typeof e.delta === "string" && e.delta.trim()) {
        const d = e.delta as string;
        setMsgs((x) => (x.length && x[x.length - 1].role === "customer" ? [...x.slice(0, -1), { role: "customer", body: (x[x.length - 1].body + d).slice(0, 1000) }] : [...x, { role: "customer", body: d }]));
      } else if (e.type === "app.dave.answer" && typeof e.text === "string") {
        setMsgs((x) => [...x, { role: "dave", body: e.text as string }]);
      }
    },
  });
  const liveOn = live.status === "connecting" || live.status === "connected" || live.status === "stopping";
  const endRef = useRef<HTMLDivElement>(null);
  const t = T[lang];
  useEffect(() => { setVoice(loadDaveVoice()); if (navigator.language?.toLowerCase().startsWith("es")) setLang("es"); }, []);
  // Hands-free: when the shopper pauses ~1.1s after speaking, send automatically.
  useEffect(() => {
    if (silence.current) clearTimeout(silence.current);
    if (!handsFree || !mic.listening || !text.trim()) return;
    silence.current = setTimeout(() => { mic.stop(); send(); }, 1100);
    return () => { if (silence.current) clearTimeout(silence.current); };
  }, [text, mic.listening, handsFree]);
  // Barge-in: speaking or typing interrupts Dave.
  useEffect(() => { if (mic.listening || mic.interim) speaker.stop(); }, [mic.listening, mic.interim]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "nearest" }); }, [msgs, showForm]);

  function say(s: string, sec = secret) {
    const listenAfter = () => { if (handsFree && mic.supported) mic.start("", LOCALE[lang]); };
    if (!speak || !sec) return listenAfter();
    speaker.speak(s, (chunk) => tts({ data: { secret: sec, text: chunk, settings: { ...voice, lang } } }), listenAfter);
  }
  async function begin() {
    setBusy(true); setErr(""); speaker.unlock();
    try { const r = await start({ data: { token, lang } }); setSecret(r.secret); setMsgs([{ role: "dave", body: r.greeting }]); say(r.greeting, r.secret); }
    catch (e) { setErr(e instanceof Error ? e.message : "Dave couldn't start. Try again."); } finally { setBusy(false); }
  }
  async function send() {
    const m = text.trim(); if (!m || !secret || busy) return; mic.stop(); speaker.stop(); speaker.unlock(); setBusy(true); setErr(""); setMsgs((x) => [...x, { role: "customer", body: m }]); setText("");
    try { const r = await turn({ data: { secret, message: m, lang } }); setMsgs((x) => [...x, { role: "dave", body: r.reply }]); say(r.reply);
      if (/test drive|prueba de manejo|appointment|cita|person|persona|salesperson|vendedor|buy|comprar/i.test(m)) setShowForm(true); }
    catch (e) { setErr(e instanceof Error ? e.message : "Dave couldn't answer. Try again."); setMsgs((x) => x.slice(0, -1)); setText(m); } finally { setBusy(false); }
  }
  async function onSubmit(f: FormData) {
    if (!secret) return; setBusy(true); setErr("");
    const s = (k: string) => String(f.get(k) ?? "").trim();
    if (f.get("consent") !== "on") { setBusy(false); setErr(lang === "es" ? "Marque la casilla de consentimiento." : "Please check the consent box."); return; }
    try {
      await submit({ data: { secret, input: { name: s("name"), email: s("email"), phone: s("phone"), consent: true as const, followup: f.get("followup") === "on", appointment: (s("appointment") || "none") as "none", time: s("time"), trade: s("trade") } } });
      rememberChatSecret(secret); setEmail(s("email")); setSent(true); setShowForm(false);
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't send. Try again."); } finally { setBusy(false); }
  }

  return <div className="mt-5 space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <label className="text-sm">{lang === "es" ? "Idioma" : "Language"} <select aria-label="Conversation language" className="ml-1 rounded-md border border-input bg-background px-2 py-1 text-sm" value={lang} onChange={(e) => setLang(e.target.value as "en" | "es")}><option value="en">English</option><option value="es">Español</option></select></label>
      <Button type="button" variant="outline" size="sm" aria-pressed={speak} onClick={() => { setSpeak((v) => !v); speaker.stop(); }}>{speak ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}{speak ? "Voice on" : "Voice off"}</Button>
      {mic.supported && <Button type="button" variant={handsFree ? "default" : "outline"} size="sm" aria-pressed={handsFree} onClick={() => { const on = !handsFree; setHandsFree(on); speaker.unlock(); if (on && secret && !speaker.speaking) mic.start(text, LOCALE[lang]); if (!on) mic.stop(); }}><Mic className="size-4" />{handsFree ? (lang === "es" ? "Manos libres activado" : "Hands-free on") : (lang === "es" ? "Manos libres" : "Hands-free")}</Button>}
      {speaker.speaking && <Button type="button" variant="ghost" size="sm" onClick={speaker.stop}>{lang === "es" ? "Detener" : "Stop talking"}</Button>}
    </div>
    <audio ref={live.audioRef} autoPlay playsInline hidden />
    {secret && <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2">
      {!liveOn ? <Button type="button" size="sm" onClick={() => { mic.stop(); speaker.stop(); setHandsFree(false); live.start(); }}><Mic className="size-4" />{lang === "es" ? "Llamada de voz en vivo" : "Live voice call"}</Button>
        : <Button type="button" size="sm" variant="destructive" onClick={live.stop}>{live.status === "connecting" ? (lang === "es" ? "Conectando… cancelar" : "Connecting… cancel") : (lang === "es" ? "Terminar llamada" : "End call")}</Button>}
      {live.status === "connected" && <Button type="button" size="sm" variant="outline" onClick={() => live.setMuted(!live.muted)}>{live.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}{live.muted ? "Unmute" : "Mute"}</Button>}
      {live.playbackBlocked && <Button type="button" size="sm" variant="outline" onClick={live.resumePlayback}><Volume2 className="size-4" />Tap to hear Dave</Button>}
      <span className="text-xs text-muted-foreground">{live.status === "connected" ? (lang === "es" ? "En vivo — habla cuando quieras; puedes interrumpir." : "Live — just talk; you can interrupt Dave anytime.") : (lang === "es" ? "Conversación natural de ida y vuelta (requiere micrófono)." : "Natural back-and-forth conversation (needs microphone).")}</span>
      {live.error && <p role="alert" className="w-full text-xs text-destructive">{live.error}</p>}
    </div>}
    {!secret ? <Button size="lg" className="w-full" disabled={busy} onClick={begin}><MessageCircle className="size-5" />{busy ? t.starting : t.start}</Button> : <>
      <div aria-live="polite" className="max-h-[28rem] space-y-3 overflow-y-auto">
        {msgs.map((m, i) => <div key={i} className={`rounded-md p-3 text-sm ${m.role === "dave" ? "border border-border bg-card" : "ml-6 bg-primary/10"}`}><p className="mb-1 text-xs font-bold text-primary">{m.role === "dave" ? "Dave" : t.you}</p><p>{m.body}</p></div>)}
        {busy && !showForm && <p role="status" className="text-xs text-muted-foreground">{t.typing}</p>}<div ref={endRef} />
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Input aria-label="Message Dave" placeholder={t.ph} maxLength={1000} value={mic.interim ? `${text} ${mic.interim}` : text} onChange={(e) => { speaker.stop(); setText(e.target.value); }} />
        <Button type="button" size="icon" variant={mic.listening ? "default" : "outline"} aria-label={mic.listening ? "Stop microphone" : "Speak your message"} disabled={!mic.supported} onClick={() => (mic.listening ? mic.stop() : mic.start(text, LOCALE[lang]))}>{mic.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}</Button>
        <Button type="submit" size="icon" aria-label="Send message" disabled={busy || !text.trim()}><Send className="size-4" /></Button>
      </form>
      {!sent && !showForm && <Button variant="outline" className="w-full" onClick={() => setShowForm(true)}><UserRound className="size-4" />{t.team}</Button>}
      {showForm && !sent && <form className="space-y-3 rounded-md border border-border bg-card p-4" onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}>
        <h3 className="font-semibold">{t.formTitle}</h3>
        <label className="block text-sm">{t.name}<Input name="name" required maxLength={80} autoComplete="name" /></label>
        <label className="block text-sm">{t.email}<Input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
        <label className="block text-sm">{t.phone}<Input name="phone" type="tel" required minLength={7} maxLength={40} autoComplete="tel" /></label>
        <label className="block text-sm">{t.want}<select name="appointment" className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-2 text-sm"><option value="none">{t.none}</option><option value="test_drive">{t.td}</option><option value="appraisal">{t.appr}</option></select></label>
        <label className="block text-sm">{t.when}<Input name="time" maxLength={200} /></label>
        <label className="block text-sm">{t.trade}<Input name="trade" maxLength={300} /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-1" />{t.consent}</label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="followup" className="mt-1" />{t.follow}</label>
        <PolicyLinks />
        <Button type="submit" className="w-full" disabled={busy}>{t.send}</Button>
      </form>}
      {sent && <div role="status" className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-4 text-sm"><p>{t.sent}</p><p className="font-semibold">{t.account}</p><p className="text-muted-foreground">{t.accountBody}</p><Button asChild className="w-full"><Link to="/my-chats" search={{ email }}>{t.accountCta}</Link></Button></div>}
    </>}
    {mic.error && <p role="alert" className="text-xs text-destructive">{mic.error}</p>}
    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
    <p className="text-xs text-muted-foreground">Dave is an AI assistant. Price, availability, trade value, rates and approvals are confirmed only by dealership staff. Dave does not approve credit or set interest rates. {mic.supported ? "To speak, tap the mic (or Hands-free) and allow access; you can always type." : ""} {speaker.mode === "browser" ? "Premium voice unavailable right now; using your phone's built-in voice." : ""}</p>
  </div>;
}
