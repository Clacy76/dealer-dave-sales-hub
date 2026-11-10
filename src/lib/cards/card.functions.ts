import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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

export const getPublicCard = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ token: Token }).parse(d))
  .handler(async ({ data }) => {
    const sb = await publicClient();
    const { data: rows, error } = await sb.rpc("public_card", { _token: data.token });
    if (error) { console.error("public_card", error.message); return null; }
    const card = (rows as { display_name: string; title: string | null; phone: string | null; email: string | null; bio: string | null; dealership_name: string; dealership_phone: string | null; dealership_website: string | null; avatar_path: string | null }[] | null)?.[0];
    if (!card) return null;
    let photo: string | null = null;
    if (card.avatar_path) {
      // Only the avatar of an active card is signed, for 60 seconds so deactivation takes effect quickly; the bucket stays private.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const s = await supabaseAdmin.storage.from("staff-photos").createSignedUrl(card.avatar_path, 60);
      photo = s.data?.signedUrl ?? null;
    }
    const { avatar_path: _a, ...rest } = card;
    return { ...rest, photo };
  });

export const submitCardLead = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    token: Token, first: z.string().trim().min(1).max(80), last: z.string().trim().max(80), email: z.string().trim().max(200), phone: z.string().trim().max(40),
    message: z.string().trim().max(1000), consent: z.literal(true),
  }).parse(d))
  .handler(async ({ data }) => {
    const sb = await publicClient();
    const { error } = await sb.rpc("submit_card_lead", { _token: data.token, _first: data.first, _last: data.last, _email: data.email, _phone: data.phone, _message: data.message, _consent: data.consent });
    if (error) return { ok: false as const, error: /consent|valid|Enter|Check|Too many|not found/i.test(error.message) ? error.message : "Could not send. Please try again." };
    return { ok: true as const };
  });
