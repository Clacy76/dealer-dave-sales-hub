import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { useLiveVoice } from "@/components/dave/use-live-voice";
import { appendDelta, nextVoicePhase, type VoicePhase } from "@/lib/dave/voice-phase";
import { Button } from "@/components/ui/button";

type Msg = { role: "dave" | "customer"; body: string };
const COPY = {
  en: { start: "Talk to D.A.I.V.E.", hint: "Tap to start a voice conversation. Your browser will ask to use the microphone.", end: "End call", mute: "Mute", unmute: "Unmute", hear: "Tap to hear D.A.I.V.E.", connecting: "Connecting to D.A.I.V.E.…", listening: "Listening… just talk", thinking: "D.A.I.V.E. is thinking…", speaking: "D.A.I.V.E. is speaking — talk to interrupt", muted: "Microphone muted", denied: "Voice didn't start (microphone blocked or unavailable). You can type to D.A.I.V.E. below.", retry: "Try voice again" },
  es: { start: "Hablar con D.A.I.V.E.", hint: "Toque para iniciar una conversación por voz. Su navegador pedirá usar el micrófono.", end: "Terminar", mute: "Silenciar", unmute: "Activar", hear: "Toque para oír a D.A.I.V.E.", connecting: "Conectando con D.A.I.V.E.…", listening: "Escuchando… hable cuando quiera", thinking: "D.A.I.V.E. está pensando…", speaking: "D.A.I.V.E. está hablando — hable para interrumpir", muted: "Micrófono silenciado", denied: "La voz no inició (micrófono bloqueado o no disponible). Puede escribirle a D.A.I.V.E. abajo.", retry: "Intentar voz otra vez" },
} as const;

/** Two-way GPT Live voice for the public sales card, through the shared /api/live relay (card mode). */
export function SalesCardVoice({ token, visitor, lang, vin, campaign, onMessages, onFallback }: { campaign?: "black-friday"; token: string; visitor: () => string; lang: "en" | "es"; vin: string | null; onMessages: (f: (m: Msg[]) => Msg[]) => void; onFallback: () => void }) {
  const T = COPY[lang];
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const langRef = useRef(lang); langRef.current = lang;
  const vinRef = useRef(vin); vinRef.current = vin;
  const live = useLiveVoice({
    prepareStart: async () => ({ accessToken: "", language: langRef.current, salesCard: { token, visitor: visitor(), ...(vinRef.current ? { vin: vinRef.current } : {}), ...(campaign ? { campaign } : {}) } }),
    onEvent: (e) => {
      setPhase((p) => nextVoicePhase(p, e.type));
      const d = e["delta"];
      if (e.type === "session.input_transcript.delta" && typeof d === "string" && d.trim()) onMessages((x) => appendDelta(x, "customer", d));
      if (e.type === "session.output_transcript.delta" && typeof d === "string" && d.trim()) onMessages((x) => appendDelta(x, "dave", d));
    },
  });
  const on = live.status === "connecting" || live.status === "connected" || live.status === "stopping";
  const failed = live.status === "closed" && !live.hasConnected && !!live.error;
  useEffect(() => { if (live.status === "connecting") setPhase("connecting"); if (live.status === "closed" || live.status === "idle") setPhase("idle"); }, [live.status]);
  useEffect(() => { if (failed) onFallback(); }, [failed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Language switch ends the current call so the next one starts in the new language.
  useEffect(() => { if (on) live.stop(); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const label = phase === "connecting" ? T.connecting : live.muted ? T.muted : phase === "speaking" ? T.speaking : phase === "thinking" ? T.thinking : T.listening;
  return (
    <div className="space-y-3">
      <audio ref={live.audioRef} autoPlay playsInline hidden />
      {!on ? (
        <>
          <button type="button" onClick={() => live.start()} className="flex w-full items-center gap-4 rounded-xl bg-primary p-4 text-left text-primary-foreground shadow-md transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-foreground/15"><Mic className="size-7" /></span>
            <span className="min-w-0"><span className="block text-lg font-bold">{T.start}</span><span className="block text-sm opacity-90">{T.hint}</span></span>
          </button>
          {failed && <p role="alert" className="text-sm text-destructive">{T.denied} <span className="block text-xs opacity-80">{live.error}</span></p>}
        </>
      ) : (
        <div className="space-y-3 rounded-xl border p-4">
          <div role="status" aria-live="polite" className="flex items-center gap-3">
            <span aria-hidden className={`size-4 shrink-0 rounded-full ${phase === "listening" ? "animate-pulse bg-primary" : phase === "speaking" ? "animate-pulse bg-accent" : phase === "thinking" || phase === "connecting" ? "animate-spin border-2 border-primary border-t-transparent" : "bg-muted-foreground/40"}`} />
            <span className="font-semibold">{label}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="destructive" className="min-h-11" onClick={() => live.stop()}><PhoneOff className="size-4" />{T.end}</Button>
            {live.status === "connected" && <Button type="button" variant="outline" className="min-h-11" aria-pressed={live.muted} onClick={() => live.setMuted(!live.muted)}>{live.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}{live.muted ? T.unmute : T.mute}</Button>}
            {live.playbackBlocked && <Button type="button" variant="outline" className="min-h-11" onClick={live.resumePlayback}><Volume2 className="size-4" />{T.hear}</Button>}
          </div>
          {live.error && <p role="alert" className="text-sm text-destructive">{live.error}</p>}
        </div>
      )}
    </div>
  );
}
