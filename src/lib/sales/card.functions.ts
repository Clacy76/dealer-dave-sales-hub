import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { publicSalesPrompt } from "./card";

function publicClient() {
  return import("@supabase/supabase-js").then(({ createClient }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    return createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } },
    });
  });
}
const Token = z.string().regex(/^[a-z0-9]{8,32}$/);
const Visitor = z.string().regex(/^[a-z0-9-]{8,64}$/);

async function visitorKey(clientId: string) {
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${clientId}`)));
  return Array.from(bytes.slice(0, 20), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Row = { display_name: string; title: string | null; phone: string | null; email: string | null; bio: string | null; avatar_path: string | null };
async function readCard(token: string): Promise<Row | null> {
  const sb = await publicClient();
  const { data, error } = await sb.rpc("diq_sales_public_card", { _token: token });
  if (error) { console.error("diq_sales_public_card", error.message); return null; }
  return ((data as Row[] | null) ?? [])[0] ?? null;
}

/** Public: only the card's public fields; photo signed for 60s so switching a card off takes effect quickly. */
export const getSalesPublicCard = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ token: Token }).parse(d))
  .handler(async ({ data }) => {
    const card = await readCard(data.token);
    if (!card) return null;
    let photo: string | null = null;
    if (card.avatar_path) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      photo = (await supabaseAdmin.storage.from("staff-photos").createSignedUrl(card.avatar_path, 60)).data?.signedUrl ?? null;
    }
    const { avatar_path: _a, ...rest } = card;
    return { ...rest, photo };
  });

/** Public, rate-limited "Talk to D.A.I.V.E. about DealerIQ". Grounded in the same approved pitch points as internal Sales D.A.I.V.E.; never writes CRM data. */
export const salesCardChat = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    token: Token, visitor: Visitor, language: z.enum(["en", "es"]),
    history: z.array(z.object({ role: z.enum(["dave", "customer"]), body: z.string().max(1500) })).max(16),
    message: z.string().trim().min(1).max(800),
  }).parse(d))
  .handler(async ({ data }) => {
    const card = await readCard(data.token);
    if (!card) return { ok: false as const, error: data.language === "es" ? "Esta tarjeta no está disponible." : "This card isn't available." };
    const sb = await publicClient();
    const { data: allowed } = await sb.rpc("diq_sales_card_chat_tick", { _token: data.token, _visitor: await visitorKey(data.visitor) });
    if (!allowed) return { ok: false as const, error: data.language === "es" ? `Demasiados mensajes. Llame o pida que ${card.display_name} le contacte.` : `Too many messages right now. Call or ask ${card.display_name} to contact you.` };
    try {
      const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
      const res = await generateChatCompletion({ model: "openai/gpt-6.1-terra", messages: [
        { role: "system", content: publicSalesPrompt(card, data.language) },
        ...data.history.map((m) => ({ role: m.role === "dave" ? ("assistant" as const) : ("user" as const), content: m.body })),
        { role: "user", content: data.message },
      ] });
      const raw = res.choices?.[0]?.message?.content;
      const reply = typeof raw === "string" ? raw.trim().slice(0, 1500) : "";
      if (!reply) throw new Error("empty reply");
      return { ok: true as const, reply };
    } catch (e) {
      console.error("sales card chat failed", e instanceof Error ? e.message : String(e));
      return { ok: false as const, error: data.language === "es" ? `D.A.I.V.E. no está disponible ahora. Llame o pida que ${card.display_name} le contacte.` : `D.A.I.V.E. is unavailable right now. Call or ask ${card.display_name} to contact you.` };
    }
  });

/** Public, consented contact request → lead in the card owner's My Leads (deduped, rate-limited, in the database). */
export const submitSalesCardLead = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    token: Token, visitor: Visitor, name: z.string().trim().min(1).max(120), store: z.string().trim().min(1).max(200),
    phone: z.string().trim().max(40), email: z.string().trim().max(200), message: z.string().trim().max(3000), consent: z.literal(true),
  }).parse(d))
  .handler(async ({ data }) => {
    const sb = await publicClient();
    const { error } = await sb.rpc("diq_sales_card_lead", { _token: data.token, _visitor: await visitorKey(data.visitor), _name: data.name, _store: data.store, _phone: data.phone, _email: data.email, _message: data.message, _consent: data.consent });
    if (error) return { ok: false as const, error: /consent|Enter|Check|Too many|not found/i.test(error.message) ? error.message : "Could not send. Please try again." };
    return { ok: true as const };
  });
