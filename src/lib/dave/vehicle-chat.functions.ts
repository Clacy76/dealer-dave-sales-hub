import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate } from "@/lib/release-gates";
import { requireQrShopper } from '@/lib/consumer/qr-entry.server';
import { clean, publicClient, runVehicleChatTurn, startVehicleChat } from './vehicle-chat-turn.server';
import { guestChatState, guestPolicy, recordGuestExchange } from '@/lib/traffic/guest.server';
import { gateDecision } from '@/lib/traffic/traffic';

const secret = z.string().regex(/^[a-f0-9]{64}$/);
const lang = z.enum(["en", "es"]).default("en");
export type VehicleChatMsg = { role: "dave" | "customer"; body: string };

/** Verified shopper: start a Dave chat for the scanned vehicle. Gated by the release flag; rate-limited in the database. */
export const vehicleChatStart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token: z.string().regex(/^[a-f0-9]{16}$/), lang }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer chat");
    return startVehicleChat(data);
  });

/** Verified shopper: one customer turn. Reply is grounded only in public-safe vehicle facts and passed through guardReply. */
export const vehicleChatTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ secret, message: z.string().trim().min(1).max(1000), lang, session: secret.optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer chat");
    const r = await runVehicleChatTurn(data);
    if (data.session) await recordGuestExchange(data.session, data.secret, data.message);
    return r;
  });

/**
 * Guest Mode: start without an account, only where the store's guest setting allows it (strict stores verify first).
 * Same hashed-secret chat and database rate limits as the verified path.
 */
export const guestVehicleChatStart = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().regex(/^[a-f0-9]{16}$/), lang }).parse(d))
  .handler(async ({ data }) => {
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer chat");
    const policy = await guestPolicy("vehicle_qr", data.token);
    if (gateDecision(policy, 0, false) === "verify_first") throw new Error("Verify your email to chat with D.A.V.E. at this dealership.");
    return startVehicleChat(data);
  });

/**
 * Guest Mode: one turn. The server, not the browser, counts completed replies in this chat and stops at the store's limit
 * or before a personalized action; the browser then offers Save My Conversation. Voice and paid speech stay verified-only.
 */
export const guestVehicleChatTurn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ secret, message: z.string().trim().min(1).max(1000), lang, session: secret.optional() }).parse(d))
  .handler(async ({ data }) => {
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer chat");
    const chat = await guestChatState(data.secret);
    const decision = chat.submitted ? "save_prompt" as const : gateDecision(chat.policy, chat.turns, false, data.message);
    if (decision !== "chat") return { gate: decision, reply: null, activeToken: null, limit: chat.policy.limit, replies: chat.turns };
    const r = await runVehicleChatTurn(data);
    if (data.session) await recordGuestExchange(data.session, data.secret, data.message);
    return { gate: null, ...r, limit: chat.policy.limit, replies: chat.turns + 1 };
  });

/** Public: shopper explicitly shares contact details; creates the dealership lead with this vehicle attached. */
export const vehicleChatSubmit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ secret, input: z.object({
    name: z.string().trim().min(1).max(80), email: z.string().trim().email().max(200), phone: z.string().trim().min(7).max(40),
    consent: z.literal(true), followup: z.boolean(), appointment: z.enum(["none", "test_drive", "appraisal"]), time: z.string().max(200), trade: z.string().max(300),
  }) }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer submission");
    const r = await publicClient().rpc("vehicle_chat_submit", { _secret: data.secret, _input: data.input as unknown as Json });
    if (r.error) throw new Error(clean(r.error.message));
    return { queued: true };
  });

/** Signed-in shopper: attach chats from this device whose submitted email matches the verified account email. */
export const claimVehicleChats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ secrets: z.array(secret).max(50) }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    if (!data.secrets.length) return { claimed: 0 };
    const r = await context.supabase.rpc("vehicle_chat_claim", { _secrets: data.secrets });
    if (r.error) throw new Error("Could not link your chats");
    return { claimed: Number(r.data ?? 0) };
  });
