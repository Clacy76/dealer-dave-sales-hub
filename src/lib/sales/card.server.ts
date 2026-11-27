// Server-only helpers shared by the public card text chat and the card voice relay.
import { demoVehicleContext, publicSalesPrompt, type DemoVehicle } from "./card";

export function cardPublicClient() {
  return import("@supabase/supabase-js").then(({ createClient }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    return createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } },
    });
  });
}

export type PublicCardRow = { display_name: string; title: string | null; phone: string | null; email: string | null; bio: string | null; bio_es?: string | null; avatar_path: string | null };
export async function readPublicCard(token: string): Promise<PublicCardRow | null> {
  const sb = await cardPublicClient();
  const { data, error } = await sb.rpc("diq_sales_public_card", { _token: token });
  if (error) { console.error("diq_sales_public_card", error.message); return null; }
  return ((data as PublicCardRow[] | null) ?? [])[0] ?? null;
}

export async function cardVisitorKey(ip: string, clientId: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${clientId}`)));
  return Array.from(bytes.slice(0, 20), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Budget tick (same per-visitor/per-card hourly limits as text chat). Records a rate-limit event only, never a lead. */
export async function cardChatTick(token: string, visitorKey: string): Promise<boolean> {
  const sb = await cardPublicClient();
  const { data } = await sb.rpc("diq_sales_card_chat_tick", { _token: token, _visitor: visitorKey });
  return data === true;
}

/** Re-decodes the demo VIN on the server so the model only ever sees NHTSA facts, never client-supplied ones. */
export async function demoVehicleFor(vin: string | undefined | null): Promise<DemoVehicle | null> {
  if (!vin) return null;
  const { decodeVinServer } = await import("@/lib/consumer/vin.server");
  const r = await decodeVinServer({ vin });
  if (!r.vehicle) return null;
  const { vin: v, year, make, model, trim, body, engine } = r.vehicle;
  return { vin: v, year, make, model, trim, body, engine };
}

export async function salesCardReply(card: Pick<PublicCardRow, "display_name" | "title">, language: "en" | "es", messages: { role: "user" | "assistant"; content: string }[], vehicle: DemoVehicle | null, extra = "", signal?: AbortSignal): Promise<string> {
  const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
  const res = await generateChatCompletion({ model: "openai/gpt-6.1-terra", messages: [
    { role: "system", content: publicSalesPrompt(card, language) + demoVehicleContext(vehicle) + extra },
    ...messages,
  ] }, signal ? { signal } : undefined);
  const raw = res.choices?.[0]?.message?.content;
  const reply = typeof raw === "string" ? raw.trim().slice(0, 1500) : "";
  if (!reply) throw new Error("empty reply");
  return reply;
}
