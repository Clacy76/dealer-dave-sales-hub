import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate } from "@/lib/release-gates";
import { guardReply } from "./vehicle-chat-guard";
import { daveSalesPrompt } from "./sales-brain";
import { needsFromMessages, needsContext } from './needs';
import { colorPivotReply } from './aging';
import { selectedVehicleToken, shoppingFiltersFromMessages, redactCreditScore, serviceDiscovery } from './shopping';
import { requireQrShopper } from '@/lib/consumer/qr-entry.server';
import { exactVehicleTitle, shopperGreeting } from '@/lib/consumer/qr-welcome';

const secret = z.string().regex(/^[a-f0-9]{64}$/);
const lang = z.enum(["en", "es"]).default("en");
export type VehicleChatMsg = { role: "dave" | "customer"; body: string };

function publicClient() {
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Dave is unavailable right now");
  return createClient<Database>(url, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } } });
}
const clean = (m: string) => /expired|available|busy|limit|too long|Enter|agree|valid|Too many|not set up|concise/i.test(m) ? m : "Dave is unavailable right now. Please try again.";

/** Public: start a Dave chat for the scanned vehicle. Gated by the release flag; rate-limited in the database. */
export const vehicleChatStart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token: z.string().regex(/^[a-f0-9]{16}$/), lang }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer chat");
    const r = await publicClient().rpc("vehicle_chat_start", { _token: data.token, _lang: data.lang });
    if (r.error) throw new Error(clean(r.error.message));
    const result = r.data as unknown as { secret: string; greeting: string; title: string; dealer: string };
    const { qrVehicleFacts } = await import('@/lib/qr/vehicle-facts.server');
    const facts = await qrVehicleFacts(data.token);
    if (!facts) throw new Error('Vehicle details are unavailable. Please try again.');
    return { ...result, title: exactVehicleTitle(facts), greeting: shopperGreeting({ dealer: result.dealer, vehicle: exactVehicleTitle(facts) }, data.lang) };
  });

/** Public: one customer turn. Reply is grounded only in public-safe vehicle facts and passed through guardReply. */
export const vehicleChatTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ secret, message: z.string().trim().min(1).max(1000), lang }).parse(d))
  .handler(async ({ data, context }) => {
    await requireQrShopper(context.supabase);
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer chat");
    const sb = publicClient();
    const g = await sb.rpc("vehicle_chat_get", { _secret: data.secret });
    if (g.error) throw new Error(clean(g.error.message));
    const chat = g.data as unknown as { token: string; transcript: VehicleChatMsg[]; turns: number; dealer: string; title: string };
    if (chat.turns >= 30) throw new Error("This chat reached its limit. Leave your details and the team will follow up");
    const { shoppingInventory } = await import('./shopping.server');
    const selected = selectedVehicleToken([...chat.transcript, {role:'customer',body:data.message}],chat.token);
    const messages = [...chat.transcript, { role: 'customer', body: data.message }];
    const filters = shoppingFiltersFromMessages(messages);
    let lookupOk = true;
    const shopping = await shoppingInventory({kind:'vehicle',access:data.secret},filters,selected).catch((e) => { if (selected!==chat.token || /expired|no longer available/i.test(String(e?.message))) throw e; lookupOk = false; return { vehicles: [], active: null, preferences: undefined, timezone: undefined }; });
    const needs = needsFromMessages([...chat.transcript, { role: 'customer', body: data.message }]);
    const { qrVehicleFacts } = await import("@/lib/qr/vehicle-facts.server");
    const v = await qrVehicleFacts(selected);
    if (!v || !v.available) throw new Error("This vehicle is no longer available");
    const { publicVehicleGuidance } = await import('./vehicle-guidance.server');
    const guidance = await publicVehicleGuidance(messages, v, data.lang);
    if (guidance !== null) {
      const saved = await sb.rpc('vehicle_chat_append', { _secret: data.secret, _customer: redactCreditScore(data.message), _dave: guidance });
      if (saved.error) throw new Error(clean(saved.error.message));
      return { reply: guidance, activeToken: selected };
    }
    const { publicWalkaroundReply } = await import('./walkaround.server');
    const walkaround = await publicWalkaroundReply(messages,v,shopping.vehicles,lookupOk,data.lang);
    if(walkaround!==null) {
      const saved=await sb.rpc('vehicle_chat_append',{_secret:data.secret,_customer:redactCreditScore(data.message),_dave:walkaround});
      if(saved.error)throw new Error(clean(saved.error.message));
      return {reply:walkaround,activeToken:selected};
    }
    const facts = { title: [v.title, v.trim].filter(Boolean).join(" "), dealer: chat.dealer, available: v.available, price: v.price, msrp: v.msrp, mileage: v.mileage, condition: v.condition, exterior: v.color, interior: v.interior, vin: v.vin, stock: v.stock, specs: v.specs, options: v.options, photos: v.photos.length };
    const { vehicleIntel } = await import("./vehicle-intel.server");
    const intel = await vehicleIntel(selected);
    const { visitTurn } = await import('./visit.server');
    const { acquisitionTurn } = await import('./acquisition.server');
    const acquisitionReply = await acquisitionTurn({kind:'vehicle',access:data.secret},messages);
    const visitReply = acquisitionReply ?? await visitTurn(data.secret, selected, messages, v.price, shopping.timezone);
    let reply = visitReply ?? serviceDiscovery(data.message) ?? colorPivotReply(shopping.preferences?.hasColorAlternatives ?? false, false) ?? '';
    const safeMessage = redactCreditScore(data.message);
    try {
      const { generateResponse } = await import("@lovable.dev/ai-gateway");
      if (!reply) await (await import('./shopping.server')).admitPublicAi({ kind: 'vehicle', access: data.secret }, 'text');
      const r = reply ? null : await generateResponse({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        instructions: daveSalesPrompt(chat.dealer, data.lang),
        input: JSON.stringify({ ENTRY:'vehicle QR', VEHICLE: facts, INTEL: intel, NEEDS: needsContext(needs, shopping.active ?? { title: facts.title, body: null }, shopping.vehicles, lookupOk), SHOPPING:shopping.vehicles, PREFERENCES:shopping.preferences, STORE:(shopping as {storeCounts?:unknown}).storeCounts, recent: chat.transcript.slice(-12), shopper: safeMessage }),
      });
      if(r) reply = r.output.flatMap((i) => i.type === "message" ? i.content.flatMap((c) => c.type === "output_text" ? [c.text] : []) : []).join("");
    } catch (e) { console.error("vehicle chat AI", e instanceof Error ? e.message : e); }
    const safe = visitReply ?? guardReply(reply, { price: v.price, msrp: v.msrp, mileage: v.mileage }, data.lang);
    const a = await sb.rpc("vehicle_chat_append", { _secret: data.secret, _customer: safeMessage, _dave: safe });
    if (a.error) throw new Error(clean(a.error.message));
    return { reply: safe, activeToken: selected };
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
