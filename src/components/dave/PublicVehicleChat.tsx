import { useEffect, useRef, useState } from "react";
import { useLiveVoice } from "./use-live-voice";
import { appendDelta, nextVoicePhase, type VoicePhase } from "@/lib/dave/voice-phase";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Mic, MicOff, Send, Volume2, VolumeX, UserRound, MessageCircle, PhoneOff, Keyboard, Download, Footprints, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDictation } from "@/components/assistant/useDictation";
import { PolicyLinks } from "@/components/legal/PolicyLinks";
import { vehicleChatStart, vehicleChatTurn, vehicleChatSubmit, type VehicleChatMsg } from "@/lib/dave/vehicle-chat.functions";
import { rememberChatSecret } from "@/lib/dave/vehicle-chat-storage";
import { daveSpeakChat } from "@/lib/dave/voice-tts.functions";
import { loadDaveVoice, DEFAULT_DAVE_VOICE, type DaveVoiceSettings } from "@/lib/dave/dave-voice";
import { useDaveSpeaker } from "@/components/dave/useDaveSpeaker";
import { ShoppingPanel } from './ShoppingPanel';
import type { ShoppingVehicle } from '@/lib/dave/shopping';
import { vehicleStarters } from '@/lib/qr/vehicle-starters';
import { WebsiteLanguageToggle } from './WebsiteLanguageToggle';
import { initialPublicChatLanguage, PUBLIC_CHAT_LANGUAGE_KEY, type PublicChatLanguage } from '@/lib/dave/public-chat-language';
import { downloadShopperTranscript, hasShopperExchange, shopperTranscript } from '@/lib/dave/shopper-transcript';
import { readWalkaround, type WalkaroundState } from '@/lib/dave/walkaround';
import { WalkaroundPanel } from './WalkaroundPanel';
import { guestVehicleChatStart, guestVehicleChatTurn } from "@/lib/dave/vehicle-chat.functions";
import { useAuth } from '@/lib/auth';
import { useGuestVisit } from '@/components/traffic/GuestVisit';
import { SaveConversationGate, type GateReason } from '@/components/traffic/SaveConversationGate';
import { gateDecision } from '@/lib/traffic/traffic';
import { GUEST_COPY } from '@/lib/traffic/guest-copy';

const LOCALE = { en: "en-US", es: "es-US" } as const;
const T = {
  en: { start: "Talk to D.A.V.E.", starting: "Connecting…", you: "You", ph: "Ask about this car, a trade-in or a test drive…", team: "Talk to the team", typing: "D.A.V.E. is typing…",
    formTitle: "Share your details with the team", name: "Name", email: "Email", phone: "Phone", want: "I'd like", none: "Questions answered", td: "A test drive", appr: "A trade-in appraisal",
    when: "Preferred day/time (optional)", trade: "Your trade-in: year, make, model, miles (optional)", consent: "I agree to share my details and this conversation with the dealership team so they can contact me about this vehicle.",
    follow: "D.A.V.E. may follow up with me only about the vehicles I asked about. No unrelated promotions.", send: "Send to the team", sent: "Sent! The team has your details and this conversation. Nobody has booked anything yet; a team member will confirm with you.",
    account: "Save your chat transcripts", accountBody: "Use your email to sign in and see this conversation anytime.", accountCta: "Get my transcripts" },
  es: { start: "Hablar con D.A.V.E.", starting: "Conectando…", you: "Usted", ph: "Pregunte sobre este auto, su intercambio o una prueba de manejo…", team: "Hablar con el equipo", typing: "D.A.V.E. está escribiendo…",
    formTitle: "Comparta sus datos con el equipo", name: "Nombre", email: "Correo", phone: "Teléfono", want: "Me gustaría", none: "Respuestas a mis preguntas", td: "Una prueba de manejo", appr: "Una tasación de mi intercambio",
    when: "Día/hora preferida (opcional)", trade: "Su intercambio: año, marca, modelo, millas (opcional)", consent: "Acepto compartir mis datos y esta conversación con el equipo del concesionario para que me contacten sobre este vehículo.",
    follow: "D.A.V.E. puede darme seguimiento solo sobre los vehículos que pregunté. Sin promociones ajenas.", send: "Enviar al equipo", sent: "¡Enviado! El equipo tiene sus datos y esta conversación. Aún no se ha reservado nada; un miembro del equipo lo confirmará.",
    account: "Guarde sus conversaciones", accountBody: "Use su correo para iniciar sesión y ver esta conversación cuando quiera.", accountCta: "Ver mis conversaciones" },
};

/** Public customer chat on the vehicle QR page. Contact details are collected only by explicit submission. */
export function PublicVehicleChat({ token, vehicleTitle, hasPrice = false, approvedPhotos = [], vehiclePrice = null }: { token: string; vehicleTitle?: string; hasPrice?: boolean; approvedPhotos?: string[]; vehiclePrice?: number|null }) {
  const start = useServerFn(vehicleChatStart), turn = useServerFn(vehicleChatTurn), submit = useServerFn(vehicleChatSubmit);
  // Guest Mode: where the store allows it, an unverified visitor chats through the guest entry points until the store's limit.
  const gStart = useServerFn(guestVehicleChatStart), gTurn = useServerFn(guestVehicleChatTurn);
  const visit = useGuestVisit(); const { user } = useAuth();
  const [saved, setSaved] = useState(false), [replyCount, setReplyCount] = useState(0), [limitReached, setLimitReached] = useState(false), [askedTeam, setAskedTeam] = useState(false);
  const [gate, setGate] = useState<{ reason: GateReason; pending: string | null } | null>(null);
  const guest = !!visit && visit.policy.mode !== 'strict' && !saved && !(user?.email && user.email_confirmed_at && user.is_anonymous !== true);
  function openGate(reason: GateReason, pending: string | null) { setGate({ reason, pending }); if (reason === 'limit') setLimitReached(true); if (pending) setText(''); visit?.track('gate_shown'); }
  const [lang, setLang] = useState<"en" | "es">("en");
  const [secret, setSecret] = useState<string | null>(null), [msgs, setMsgs] = useState<VehicleChatMsg[]>([]), [text, setText] = useState("");
  const [activeToken,setActiveToken] = useState(token);
  const [activeVehicle,setActiveVehicle] = useState<ShoppingVehicle|null>(null);
  const [liveWalkaround,setLiveWalkaround] = useState<WalkaroundState|null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [speak, setSpeak] = useState(true), [handsFree, setHandsFree] = useState(false);
  const [voice, setVoice] = useState<DaveVoiceSettings>(DEFAULT_DAVE_VOICE);
  const tts = useServerFn(daveSpeakChat);
  const speaker = useDaveSpeaker(voice, lang);
  const silence = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showForm, setShowForm] = useState(false), [sent, setSent] = useState(false), [email, setEmail] = useState("");
  const mic = useDictation(setText);
  // Mode 1 "Talk to Dave": one tap → continuous live call (Scout's GPT Live WebRTC architecture: server VAD, auto turn-taking,
  // barge-in, echo cancellation). Mode 2 "Text chat": typed messages, optional dictation, explicit Send.
  const [mode, setMode] = useState<"voice" | "text" | null>(null);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [fallback, setFallback] = useState(false); // live voice unavailable → browser hands-free loop
  const secretRef = useRef<string | null>(null);
  const quiet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useLiveVoice({
    prepareStart: async () => ({ accessToken: secretRef.current ?? "", language: lang }),
    onEvent: (e) => {
      setPhase((p) => nextVoicePhase(p, e.type));
      const d = e["delta"], txt = e["text"];
      if (e.type === "session.input_transcript.delta" && typeof d === "string" && d.trim()) {
        setMsgs((x) => appendDelta(x, "customer", d));
      } else if (e.type === "session.output_transcript.delta" && typeof d === "string") {
        setMsgs((x) => appendDelta(x, "dave", d, 3000));
        if (quiet.current) clearTimeout(quiet.current);
        quiet.current = setTimeout(() => setPhase((p) => (p === "speaking" ? "listening" : p)), 1500);
      } else if (e.type === "app.dave.answer" && typeof txt === "string") {
        const guided=readWalkaround([{role:'dave',body:txt}]);
        if(guided)setLiveWalkaround(guided);
        else if(/^(?:Walkaround ended|Recorrido terminado)/.test(txt))setLiveWalkaround(null);
        else if(/test drive|prueba|appointment|cita/i.test(txt))setShowForm(true);
      }
    },
  });
  const liveOn = live.status === "connecting" || live.status === "connected" || live.status === "stopping";
  // Live call failed before connecting (e.g. WebRTC blocked) → keep voice mode working with the hands-free fallback.
  useEffect(() => {
    if (mode === "voice" && live.status === "closed" && !live.hasConnected && live.error && !fallback) startFallback();
  }, [live.status, live.error]);
  useEffect(() => { if (live.status === "connecting") setPhase("connecting"); }, [live.status]);
  const handsFreeOn = handsFree && mode === "voice";
  const endRef = useRef<HTMLDivElement>(null);
  const t = T[lang];
  const guided=readWalkaround(msgs)??liveWalkaround;
  const selectedActive=activeVehicle?.token===activeToken?activeVehicle:null;
  const guidedTitle=activeToken===token?vehicleTitle??'Vehicle':selectedActive?.title??(lang==='es'?'Vehículo seleccionado':'Selected vehicle');
  const guidedPhotos=activeToken===token?approvedPhotos:selectedActive?.photo?[selectedActive.photo]:[];
  const guidedPrice=activeToken===token?vehiclePrice:selectedActive?.price??null;
  useEffect(() => {
    setVoice(loadDaveVoice());
    let saved: string | null = null;
    try { saved = localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY); } catch { /* unavailable storage */ }
    setLang(initialPublicChatLanguage(saved, navigator.language ?? 'en'));
  }, []);
  function changeLanguage(next: PublicChatLanguage) {
    endVoice(); mic.cancel(); setMode(current => current === 'voice' ? 'text' : current); setLang(next);
    try { localStorage.setItem(PUBLIC_CHAT_LANGUAGE_KEY, next); } catch { /* device preference only */ }
  }
  // Hands-free: when the shopper pauses ~1.1s after speaking, send automatically.
  useEffect(() => {
    if (silence.current) clearTimeout(silence.current);
    if (!handsFreeOn || !mic.listening || !text.trim()) return;
    silence.current = setTimeout(() => { mic.stop(); send(); }, 1100);
    return () => { if (silence.current) clearTimeout(silence.current); };
  }, [text, mic.listening, handsFreeOn]);
  // Barge-in: speaking or typing interrupts Dave.
  useEffect(() => { if (mic.listening || mic.interim) speaker.stop(); }, [mic.listening, mic.interim]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "nearest" }); }, [msgs, showForm]);

  function say(s: string, sec = secret) {
    const listenAfter = () => { if (handsFreeRef.current && mic.supported) mic.start("", LOCALE[lang]); };
    if (!speak || !sec || guest) return listenAfter();
    speaker.speak(s, (chunk) => tts({ data: { secret: sec, text: chunk, settings: { ...voice, lang } } }), listenAfter);
  }
  const handsFreeRef = useRef(false);
  useEffect(() => { handsFreeRef.current = handsFreeOn; }, [handsFreeOn]);
  async function ensureChat(): Promise<{ secret: string; greeting: string } | null> {
    if (secretRef.current) return { secret: secretRef.current, greeting: "" };
    const r = guest ? await gStart({ data: { token, lang } }) : await start({ data: { token, lang } });
    secretRef.current = r.secret; setSecret(r.secret); rememberChatSecret(r.secret);
    return r;
  }
  async function beginText() {
    setMode("text"); setBusy(true); setErr(""); endVoice();
    try { const r = await ensureChat(); if (r?.greeting) setMsgs((x) => [...x, { role: "dave", body: r.greeting }]); }
    catch (e) { setErr(e instanceof Error ? e.message : "D.A.V.E. couldn't start. Try again."); } finally { setBusy(false); }
  }
  async function beginVoice() {
    setMode("voice"); setBusy(true); setErr(""); setFallback(false); speaker.unlock(); mic.stop(); speaker.stop();
    try {
      const r = await ensureChat();
      if (typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices?.getUserMedia) startFallback(r?.greeting);
      else { setPhase("connecting"); live.start(); }
    } catch (e) { setErr(e instanceof Error ? e.message : "D.A.V.E. couldn't start. Try again."); setMode(null); } finally { setBusy(false); }
  }
  function startFallback(greeting?: string) {
    if (!mic.supported) { setErr(lang === "es" ? "La voz no está disponible en este navegador. Use el chat de texto." : "Voice isn't available in this browser. Please use Text chat."); setMode("text"); return; }
    setFallback(true); setSpeak(true); setHandsFree(true); handsFreeRef.current = true; setPhase("listening");
    if (greeting) {
      setMsgs(x => [...x, { role: 'dave', body: greeting }]);
      // On-device fallback only: the pending DB contract does not yet persist this normalized opening for paid TTS.
      void speaker.speak(greeting, async () => ({ ok: false as const }), () => { if (handsFreeRef.current) mic.start('', LOCALE[lang]); });
    } else mic.start("", LOCALE[lang]);
  }
  function endVoice() {
    live.stop(); setHandsFree(false); handsFreeRef.current = false; mic.stop(); speaker.stop(); setFallback(false); setPhase("idle");
  }
  async function send(explicit?: string, asVerified = false) {
    const secret = secretRef.current; const m = (explicit??text).trim(); if (!m || !secret || busy) return;
    const asGuest = guest && !asVerified;
    if (asGuest && visit) { const over = limitReached || replyCount >= visit.policy.limit; if (over || gateDecision(visit.policy, replyCount, false, m) === 'save_prompt') { openGate(over ? 'limit' : 'action', m); return; } } mic.stop(); speaker.stop(); speaker.unlock(); setBusy(true); setErr(""); setMsgs((x) => [...x, { role: "customer", body: m }]); setText("");
    try { const session = visit?.session() ?? null;
      const raw = asGuest ? await gTurn({ data: { secret, message: m, lang, ...(session ? { session } : {}) } }) : { gate: null, ...(await turn({ data: { secret, message: m, lang, ...(session ? { session } : {}) } })) };
      const reply = raw.reply, active = raw.activeToken;
      // The server counts replies too: if it stops the guest, the question is kept and the save prompt opens.
      if (raw.gate || reply === null || active === null) { setMsgs((x) => x.slice(0, -1)); openGate(raw.gate === 'save_prompt' && replyCount < (visit?.policy.limit ?? 0) ? 'action' : 'limit', m); return; }
      const r = { reply, activeToken: active }; setReplyCount((n) => n + 1);
      setActiveToken(r.activeToken); setMsgs((x) => [...x, { role: "dave", body: r.reply }]);
      const tour=readWalkaround([{role:'dave',body:r.reply}]);if(tour)setLiveWalkaround(tour);else if(/^(?:Walkaround ended|Recorrido terminado)/.test(r.reply))setLiveWalkaround(null);
      say(r.reply);
      if (!asGuest && /test drive|prueba de manejo|appointment|cita|person|persona|salesperson|vendedor|buy|comprar/i.test(m)) setShowForm(true); }
    catch (e) { setErr(e instanceof Error ? e.message : "D.A.V.E. couldn't answer. Try again."); setMsgs((x) => x.slice(0, -1)); setText(m); } finally { setBusy(false); }
  }
  async function askStarter(q: string) {
    if (busy) return; endVoice(); setMode("text"); setBusy(true); setErr("");
    try { const r = await ensureChat(); if (r?.greeting) setMsgs((x) => [...x, { role: "dave", body: r.greeting }]); }
    catch (e) { setErr(e instanceof Error ? e.message : "D.A.V.E. couldn't start. Try again."); setBusy(false); return; }
    setBusy(false); await send(q);
  }
  function selectCar(v:ShoppingVehicle) {
    // End the current call before a text selection; the next call restores the same transcript/active car.
    endVoice();setLiveWalkaround(null);setMode('text');void send(`[Vehicle selection: ${v.token}] ${lang === 'es' ? 'Hablemos del' : "Let's talk about the"} ${v.title}.`);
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

  return <div className="mt-5 space-y-3" lang={lang}>
    <div className="flex flex-wrap items-center gap-2">
      <WebsiteLanguageToggle lang={lang} label={lang === "es" ? "Idioma del chat" : "Chat language"} disabled={liveOn || busy} onChange={changeLanguage} />
      {mode === "text" && <Button type="button" variant="outline" size="sm" aria-pressed={speak} onClick={() => { setSpeak((v) => !v); speaker.stop(); }}>{speak ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}{speak ? (lang === "es" ? "Leer respuestas" : "Read replies aloud") : (lang === "es" ? "Sin voz" : "Replies muted")}</Button>}
    </div>
    <audio ref={live.audioRef} autoPlay playsInline hidden />
    <p className="text-xs text-muted-foreground">{lang==='es'?'Los mensajes se guardan para revisión del personal autorizado de este concesionario, incluso durante la conversación. DealerIQ no guarda grabaciones del micrófono. Compartir contacto y solicitar seguimiento requiere su consentimiento por separado.':'Messages are saved for authorized staff at this dealership to review, including while you chat. DealerIQ does not store microphone recordings. Sharing contact details and requesting follow-up require your separate consent.'}</p>
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="How to chat with D.A.V.E.">
      <Button size="lg" variant={mode === "text" ? "outline" : "default"} disabled={busy || mode === "voice" || guest} onClick={beginVoice}><Mic className="size-5" />{t.start}</Button>
      <Button size="lg" variant={mode === "text" ? "default" : "outline"} disabled={busy || mode === "text"} onClick={beginText}><Keyboard className="size-5" />{lang === "es" ? "Chat de texto" : "Text chat"}</Button>
    </div>
    {guest && <p className="text-xs text-muted-foreground">{GUEST_COPY[lang].voiceLater}</p>}
    {!guided&&<Button type="button" variant="outline" className="h-auto w-full whitespace-normal py-3" disabled={busy||liveOn} onClick={()=>void askStarter(lang==='es'?'Iniciar recorrido guiado de este vehículo':'Walk me around this vehicle')}><Footprints className="size-4 shrink-0"/>{lang==='es'?'Guíeme por este vehículo':'Walk me around this vehicle'}</Button>}
    {guided&&<WalkaroundPanel state={guided} lang={lang} title={guidedTitle} price={guidedPrice} photos={guidedPhotos} disabled={busy||liveOn} onCommand={q=>void askStarter(q)}/>}
    {vehicleTitle && !liveOn && msgs.filter(m => m.role === "customer").length === 0 && <div className="space-y-1.5" data-testid="starter-prompts">
      <p className="text-xs font-semibold text-muted-foreground">{lang === "es" ? "Pregunte algo rápido" : "Quick questions"}</p>
      <div className="flex flex-wrap gap-2">{vehicleStarters(vehicleTitle, lang, hasPrice).map(q => <Button key={q} type="button" size="sm" variant="secondary" className="h-auto whitespace-normal py-1.5 text-left text-xs" disabled={busy} onClick={() => void askStarter(q)}>{q}</Button>)}</div>
    </div>}
    {mode === "voice" && <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3" data-testid="voice-panel">
      <div className="flex items-center gap-3">
        <span aria-hidden className={`size-4 shrink-0 rounded-full ${phase === "listening" ? "animate-pulse bg-primary" : phase === "speaking" ? "animate-pulse bg-accent" : phase === "thinking" ? "animate-spin border-2 border-primary border-t-transparent" : "bg-muted-foreground/40"}`} />
        <p role="status" aria-live="polite" className="text-sm font-semibold">{
          busy || phase === "connecting" ? (lang === "es" ? "Conectando con D.A.V.E.…" : "Connecting to D.A.V.E.…")
          : speaker.speaking || phase === "speaking" ? (lang === "es" ? "D.A.V.E. está hablando — hable para interrumpir" : "D.A.V.E. is speaking — just talk to interrupt")
          : phase === "thinking" || (fallback && busy) ? (lang === "es" ? "D.A.V.E. está pensando…" : "D.A.V.E. is thinking…")
          : mic.error && !liveOn ? (lang === "es" ? "Micrófono no disponible — escriba abajo" : "Mic unavailable — type below")
          : live.muted ? (lang === "es" ? "Micrófono silenciado" : "Mic muted")
          : phase === "listening" || mic.listening ? (lang === "es" ? "Escuchando… hable cuando quiera" : "Listening… just talk")
          : (lang === "es" ? "Llamada terminada" : "Call ended")}</p>
      </div>
      {fallback && mic.interim && <p className="text-xs italic text-muted-foreground">“{mic.interim}”</p>}
      <div className="flex flex-wrap gap-2">
        {(liveOn || fallback) ? <>
          <Button type="button" size="sm" variant="destructive" onClick={endVoice}><PhoneOff className="size-4" />{lang === "es" ? "Terminar" : "End"}</Button>
          {live.status === "connected" && <Button type="button" size="sm" variant="outline" onClick={() => live.setMuted(!live.muted)}>{live.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}{live.muted ? (lang === "es" ? "Activar" : "Unmute") : (lang === "es" ? "Silenciar" : "Mute")}</Button>}
          {fallback && speaker.speaking && <Button type="button" size="sm" variant="outline" onClick={() => { speaker.stop(); mic.start("", LOCALE[lang]); }}>{lang === "es" ? "Interrumpir" : "Interrupt"}</Button>}
          {live.playbackBlocked && <Button type="button" size="sm" variant="outline" onClick={live.resumePlayback}><Volume2 className="size-4" />{lang === "es" ? "Toque para oír a D.A.V.E." : "Tap to hear D.A.V.E."}</Button>}
        </> : <Button type="button" size="sm" onClick={beginVoice}><Mic className="size-4" />{lang === "es" ? "Reconectar" : "Reconnect"}</Button>}
      </div>
      {fallback && <p className="text-xs text-muted-foreground">{lang === "es" ? "Modo de voz básico: D.A.V.E. escucha, responde y vuelve a escuchar solo." : "Basic voice mode: D.A.V.E. listens, replies, then listens again on his own."}</p>}
      {live.error && !fallback && <p role="alert" className="text-xs text-destructive">{live.error}</p>}
    </div>}
    {secret && <>
      <div aria-live="polite" className="max-h-[28rem] space-y-3 overflow-y-auto">
        {msgs.map((m, i) => <div key={i} className={`rounded-md p-3 text-sm ${m.role === "dave" ? "border border-border bg-card" : "ml-6 bg-primary/10"}`}><p className="mb-1 text-xs font-bold text-primary">{m.role === "dave" ? "D.A.V.E." : t.you}</p><p className="whitespace-pre-line">{m.body}</p></div>)}
        {busy && !showForm && <p role="status" className="text-xs text-muted-foreground">{t.typing}</p>}<div ref={endRef} />
      </div>
      {guided&&guided.step<7&&!guided.paused&&<Button type="button" className="w-full" disabled={busy||liveOn} onClick={()=>void askStarter(lang==='es'?'Siguiente':'Next')}>{lang==='es'?'Continuar recorrido':'Continue walkaround'}<ArrowRight className="size-4"/></Button>}
      {hasShopperExchange(msgs) && <Button type="button" variant="outline" className="w-full" onClick={() => void downloadShopperTranscript(shopperTranscript(msgs, vehicleTitle ?? 'Vehicle', lang)).catch(() => setErr(lang === 'es' ? 'No se pudo descargar. Inténtelo de nuevo.' : 'Download failed. Please try again.'))}><Download className="size-4" />{lang === 'es' ? 'Descargar conversación' : 'Download transcript'}</Button>}
      {mode === "text" && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Input aria-label="Message D.A.V.E." placeholder={t.ph} maxLength={1000} value={mic.interim ? `${text} ${mic.interim}` : text} onChange={(e) => { speaker.stop(); setText(e.target.value); }} />
        <Button type="button" size="icon" variant={mic.listening ? "default" : "outline"} aria-label={mic.listening ? (lang === 'es' ? 'Detener micrófono' : 'Stop microphone') : (lang === 'es' ? 'Dictar mensaje' : 'Speak your message')} disabled={!mic.supported} onClick={() => (mic.listening ? mic.stop() : mic.start(text, LOCALE[lang]))}>{mic.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}</Button>
        <Button type="submit" size="icon" aria-label={lang === 'es' ? 'Enviar mensaje' : 'Send message'} disabled={busy || !text.trim()}><Send className="size-4" /></Button>
      </form>}
      {guest && visit && !gate && <p role="status" className="text-xs text-muted-foreground">{GUEST_COPY[lang].remaining(limitReached ? 0 : Math.max(0, visit.policy.limit - replyCount), visit.policy.mode)}</p>}
      {gate && visit && <SaveConversationGate lang={lang} reason={gate.reason} pending={gate.pending} chatSecret={secret} salespersonAsked={askedTeam}
        onSaved={() => { const p = gate.pending; setSaved(true); setGate(null); setLimitReached(false); setMsgs((x) => [...x, { role: 'dave', body: GUEST_COPY[lang].saved }]); if (p) void send(p, true); }}
        onKeepBrowsing={() => { const p = gate.pending; visit.track('keep_browsing'); setGate(null); if (p) setText(p); }}
        onSalesperson={() => { visit.track('salesperson_request'); setAskedTeam(true); }} />}
      {!sent && !showForm && !gate && <Button variant="outline" className="w-full" onClick={() => guest ? openGate('team', null) : setShowForm(true)}><UserRound className="size-4" />{t.team}</Button>}
      <ShoppingPanel entry={{kind:'vehicle',access:secret}} activeToken={activeToken} onSelect={selectCar} onActive={setActiveVehicle} disabled={busy||liveOn}/>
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
    <p className="text-xs text-muted-foreground">{lang === 'es' ? 'D.A.V.E. es un asistente de IA. Solo el personal del concesionario confirma precios, disponibilidad, valor de intercambio, tasas y aprobaciones. D.A.V.E. no aprueba crédito ni fija tasas de interés.' : 'D.A.V.E. is an AI assistant. Price, availability, trade value, rates and approvals are confirmed only by dealership staff. D.A.V.E. does not approve credit or set interest rates.'} {lang === "es" ? "Hablar con D.A.V.E. pide permiso de micrófono; puede cambiar al chat de texto." : "Talk to D.A.V.E. asks for microphone permission; you can switch to Text chat anytime."} {speaker.mode === "browser" ? (lang === 'es' ? 'La voz premium no está disponible; se usa la voz del teléfono.' : "Premium voice unavailable right now; using your phone's built-in voice.") : ""}</p>
  </div>;
}
