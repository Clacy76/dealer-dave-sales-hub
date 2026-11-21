import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DAVE_TONES, DAVE_VOICES } from "./dave-voice";
import { spokenMoney } from './spoken-money';
import { requireQrShopper } from '@/lib/consumer/qr-entry.server';

const settings = z.object({
  voice: z.enum(DAVE_VOICES.map((v) => v.id) as [string, ...string[]]),
  tone: z.enum(Object.keys(DAVE_TONES) as [keyof typeof DAVE_TONES, ...(keyof typeof DAVE_TONES)[]]),
  speed: z.number().min(0.8).max(1.3),
  lang: z.enum(["en", "es"]),
});
type Settings = z.infer<typeof settings>;
export const PREMIUM_VOICE_PROVIDER = "Lovable AI · Gemini 3.1 Flash TTS";

async function synth(text: string, s: Settings): Promise<{ audio: string; mime: string }> {
  const { generateSpeech } = await import("@lovable.dev/ai-gateway");
  const pace = s.speed >= 1.15 ? "a brisk, lively pace" : s.speed <= 0.9 ? "a relaxed, unhurried pace" : "a natural conversational pace";
  const lang = s.lang === "es" ? "in natural Latin American Spanish, as a native Spanish speaker" : "in natural American English";
  const prompt = `Read the following line aloud ${lang}, ${DAVE_TONES[s.tone]}, at ${pace}, with expressive natural intonation. Pronounce vehicle model names and trims correctly (e.g. "X5 xDrive45e" as "X five, x-drive forty-five e"). Say only the line:\n${spokenMoney(text, s.lang)}`;
  const r = await generateSpeech({
    model: "google/gemini-3.1-flash-tts-preview",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { languageCode: s.lang === "es" ? "es-US" : "en-US", voiceConfig: { prebuiltVoiceConfig: { voiceName: s.voice } } } },
  });
  const buf = new Uint8Array(await (await r.blob()).arrayBuffer());
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { audio: btoa(bin), mime: r.contentType || "audio/wav" };
}

function publicClient() {
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Voice unavailable");
  return createClient<Database>(url, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } } });
}

/** Public: speak a chunk of one of Dave's own replies in this chat. Arbitrary text is refused, so the endpoint can't be used as a free TTS service. */
export const daveSpeakChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ secret: z.string().regex(/^[a-f0-9]{64}$/), text: z.string().trim().min(1).max(400), settings }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    const g = await publicClient().rpc("vehicle_chat_get", { _secret: data.secret });
    if (g.error) return { ok: false as const };
    const transcript = ((g.data as { transcript?: { role: string; body: string }[] })?.transcript ?? []).filter((m) => m.role === "dave").slice(-1);
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    if (!transcript.some((m) => norm(m.body).includes(norm(data.text)))) return { ok: false as const };
    // Per-chat paid voice budget, counted atomically in the database.
    const budget = await publicClient().rpc("vehicle_chat_voice_use", { _secret: data.secret, _kind: "tts" });
    if (budget.error || budget.data !== true) return { ok: false as const };
    // Dealership-wide and platform-wide hourly paid voice budget.
    try { await (await import("./shopping.server")).admitPublicAi({ kind: "vehicle", access: data.secret }, "voice"); } catch { return { ok: false as const }; }
    try { return { ok: true as const, ...(await synth(data.text, data.settings)) }; }
    catch (e) { console.error("dave tts", e instanceof Error ? e.message : e); return { ok: false as const }; }
  });

/** Signed-in staff: preview a voice in Test Dave. */
export const daveVoicePreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(1).max(300), settings }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("memberships").select("dealership_id").eq("user_id", context.userId).eq("active", true).limit(1);
    if (!m?.length) throw new Error("Only dealership staff can preview voices");
    try { return { ok: true as const, provider: PREMIUM_VOICE_PROVIDER, ...(await synth(data.text, data.settings)) }; }
    catch (e) { console.error("dave tts preview", e instanceof Error ? e.message : e); return { ok: false as const, provider: PREMIUM_VOICE_PROVIDER }; }
  });
