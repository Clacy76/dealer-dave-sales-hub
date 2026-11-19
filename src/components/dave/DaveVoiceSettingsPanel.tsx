import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Play, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DAVE_TONES, DAVE_VOICES, loadDaveVoice, saveDaveVoice, type DaveTone, type DaveVoiceId, type DaveVoiceSettings } from "@/lib/dave/dave-voice";
import { daveVoicePreview } from "@/lib/dave/voice-tts.functions";
import { useDaveSpeaker } from "@/components/dave/useDaveSpeaker";

const SAMPLE = {
  en: "Hey, great choice! This X5 xDrive45e has about forty-five thousand miles, and it's a plug-in hybrid. Want me to line up a test drive?",
  es: "¡Excelente elección! Esta X5 xDrive45e tiene unas cuarenta y cinco mil millas y es híbrida enchufable. ¿Le preparo una prueba de manejo?",
};

/** Test Dave: choose and preview Dave's voice. Saved on this device and used by the vehicle QR page opened here. */
export function DaveVoiceSettingsPanel() {
  const preview = useServerFn(daveVoicePreview);
  const [s, setS] = useState<DaveVoiceSettings>(loadDaveVoiceSafe());
  const [lang, setLang] = useState<"en" | "es">("en"), [status, setStatus] = useState("");
  const speaker = useDaveSpeaker(s, lang);
  useEffect(() => { setS(loadDaveVoice()); }, []);
  function update(p: Partial<DaveVoiceSettings>) { const n = { ...s, ...p }; setS(n); saveDaveVoice(n); }
  async function play() {
    speaker.unlock(); setStatus("Generating…"); const t0 = performance.now(); let first = 0;
    await speaker.speak(SAMPLE[lang], async (chunk) => { const r = await preview({ data: { text: chunk, settings: { ...s, lang } } }); if (!first) { first = Math.round(performance.now() - t0); setStatus(r.ok ? `Premium voice (${r.provider}) · first audio in ${(first / 1000).toFixed(1)}s` : "Premium voice unavailable — playing your browser's built-in voice instead."); } return r; });
  }
  return <section className="mb-6 rounded-md border border-border bg-card p-4">
    <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Volume2 className="size-5" />D.A.I.V.E.'s voice</h2>
    <p className="mt-1 text-xs text-muted-foreground">Natural neural voices from Lovable AI. Choices are saved on this device and used when you open a vehicle QR page here. Customers' phones use the default (Puck, jovial) until dealership-wide voice saving is added.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm">Voice<select className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={s.voice} onChange={(e) => update({ voice: e.target.value as DaveVoiceId })}>{DAVE_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
      <label className="text-sm">Tone<select className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={s.tone} onChange={(e) => update({ tone: e.target.value as DaveTone })}>{(Object.keys(DAVE_TONES) as DaveTone[]).map((t) => <option key={t} value={t}>{t === "jovial" ? "Jovial & upbeat" : t === "professional" ? "Professional" : "Calm & reassuring"}</option>)}</select></label>
      <label className="text-sm">Speed · {s.speed.toFixed(2)}×<input type="range" min={0.8} max={1.3} step={0.05} value={s.speed} onChange={(e) => update({ speed: Number(e.target.value) })} className="mt-3 block w-full" /></label>
      <label className="text-sm">Preview language<select className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={lang} onChange={(e) => setLang(e.target.value as "en" | "es")}><option value="en">English</option><option value="es">Español</option></select></label>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {speaker.speaking ? <Button variant="outline" onClick={speaker.stop}><Square className="size-4" />Stop</Button> : <Button onClick={play}><Play className="size-4" />Preview voice</Button>}
      {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}
    </div>
  </section>;
}
function loadDaveVoiceSafe(): DaveVoiceSettings { return { voice: "Puck", tone: "jovial", speed: 1.05 }; }
