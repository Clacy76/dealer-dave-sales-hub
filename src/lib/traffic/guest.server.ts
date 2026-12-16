import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { questionTopics, readPolicy, type GuestPolicy, type GuestSource } from "./traffic";

/** Publishable-key client with no session: every call below runs as a signed-out visitor through the checked `lot_guest_*` functions. */
export function trafficClient() {
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Unavailable right now");
  return createClient<Database>(url, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } } });
}

/** The store's guest setting for this QR link, read from the database by the link's own token. A failed read is treated as strict. */
export async function guestPolicy(source: GuestSource, token: string): Promise<GuestPolicy> {
  const r = await trafficClient().rpc("lot_guest_policy", { _source: source, _token: token });
  if (r.error || !r.data) return { mode: "strict", limit: 1 };
  return readPolicy(r.data);
}

/** Completed replies and the gate that applies to this vehicle chat; the chat secret is the only credential. */
export async function guestChatState(secret: string) {
  const g = await trafficClient().rpc("vehicle_chat_get", { _secret: secret });
  if (g.error || !g.data) throw new Error("Chat expired. Please scan again");
  const chat = g.data as unknown as { token: string; turns: number; submitted: boolean };
  return { turns: Number(chat.turns) || 0, submitted: chat.submitted === true, policy: await guestPolicy("vehicle_qr", chat.token) };
}

/** Counts one completed reply on the guest's visit with topic tags only; never blocks or fails the chat. */
export async function recordGuestExchange(session: string, chat: string, message: string) {
  try { await trafficClient().rpc("lot_guest_exchange", { _session: session, _chat: chat, _topics: questionTopics(message) }); }
  catch (e) { console.error("lot traffic exchange", e instanceof Error ? e.message : e); }
}

/**
 * Inventory browsing inside a vehicle QR chat: a verified shopper as before, or a guest holding a live chat
 * at a store whose guest setting is not strict. The chat secret still scopes every result to that store.
 */
export async function requireVehicleShopper(secret: string) {
  const { requireQrShopperRequest } = await import("@/lib/consumer/qr-entry.server");
  try { await requireQrShopperRequest(); return; }
  catch (verifiedError) {
    const state = await guestChatState(secret);
    if (state.policy.mode === "strict") throw verifiedError;
  }
}
