/** Browser-safe Dave voice settings. Premium voices are Lovable AI (Gemini) prebuilt neural voices. */
export const DAVE_VOICES = [
  { id: "Puck", label: "Puck — upbeat, friendly male (default)" },
  { id: "Achird", label: "Achird — warm, approachable male" },
  { id: "Fenrir", label: "Fenrir — energetic, excited male" },
  { id: "Umbriel", label: "Umbriel — easygoing, relaxed male" },
  { id: "Charon", label: "Charon — clear, informative male" },
  { id: "Orus", label: "Orus — confident, firm male" },
  { id: "Aoede", label: "Aoede — breezy female" },
  { id: "Kore", label: "Kore — confident female" },
] as const;
export type DaveVoiceId = (typeof DAVE_VOICES)[number]["id"];
export const DAVE_TONES = {
  jovial: "warm, upbeat and jovial but professional, like a friendly car-sales guide who's genuinely happy to help; smile in your voice",
  professional: "polished, confident and professional, friendly but businesslike",
  calm: "calm, reassuring and relaxed, unhurried and kind",
} as const;
export type DaveTone = keyof typeof DAVE_TONES;
export type DaveVoiceSettings = { voice: DaveVoiceId; tone: DaveTone; speed: number };
export const DEFAULT_DAVE_VOICE: DaveVoiceSettings = { voice: "Puck", tone: "jovial", speed: 1.05 };
const KEY = "dealeriq.daveVoice";
export function loadDaveVoice(): DaveVoiceSettings {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (v && DAVE_VOICES.some((x) => x.id === v.voice) && v.tone in DAVE_TONES) return { voice: v.voice, tone: v.tone, speed: Math.min(1.3, Math.max(0.8, Number(v.speed) || 1)) }; } catch { /* ignore */ }
  return { ...DEFAULT_DAVE_VOICE };
}
export function saveDaveVoice(s: DaveVoiceSettings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }

/** Split a reply into speakable chunks so the first sentence plays while the rest synthesizes. */
export function speechChunks(text: string, max = 220): string[] {
  const parts = text.replace(/\s+/g, " ").trim().match(/[¡¿]?[^.!?¡¿]+[.!?]+["')\]]*|[¡¿]?[^.!?¡¿]+$/g) ?? [];
  const out: string[] = [];
  for (const p of parts.map((s) => s.trim()).filter(Boolean)) {
    const last = out[out.length - 1];
    if (out.length > 0 && last !== undefined && last.length + p.length < 90) out[out.length - 1] = `${last} ${p}`; else out.push(p.slice(0, max));
  }
  return out.slice(0, 8);
}
