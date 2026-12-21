import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { guestPolicy, trafficClient } from "./guest.server";
import { GATE_SOURCES, readPolicy } from "./traffic";

const secret = z.string().regex(/^[a-f0-9]{64}$/);
/** Link kinds only. Whether a sign link is a service visit is decided by the database from the sign itself. */
const source = z.enum(GATE_SOURCES);
const token = z.string().regex(/^[a-z0-9]{8,32}$/);

/** Public: which guest gate this QR link uses. Says nothing about any visitor. */
export const lotGuestPolicy = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ source, token }).parse(d))
  .handler(async ({ data }) => guestPolicy(data.source, data.token));

/**
 * Public: record a QR opening. Only the link token, the visitor's own random visit/browser tokens and the language
 * reach the database: no IP address, user agent or other request detail is read or stored here.
 */
export const lotGuestOpen = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ source, token, session: secret.nullable(), device: z.union([secret, z.literal("none")]).nullable(), lang: z.enum(["en", "es"]) }).parse(d))
  .handler(async ({ data }) => {
    const r = await trafficClient().rpc("lot_guest_open", { _source: data.source, _token: data.token, _session: data.session as string, _device: data.device as string, _lang: data.lang });
    if (r.error || !r.data) return null;
    const o = r.data as Record<string, unknown>;
    const str = (k: string) => (typeof o[k] === "string" && /^[a-f0-9]{64}$/.test(o[k] as string) ? (o[k] as string) : null);
    return { ...readPolicy(o), session: str("session"), device: str("device"), deviceDays: 30, visit: Number(o["visit"]) || 1, identified: o["identified"] === true };
  });

export const lotGuestPing = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ session: secret, ms: z.number().int().min(0).max(120000) }).parse(d))
  .handler(async ({ data }) => { await trafficClient().rpc("lot_guest_ping", { _session: data.session, _ms: data.ms }); return { ok: true }; });

export const lotGuestTrack = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ session: secret, kind: z.enum(["gate_shown", "keep_browsing", "save_started", "salesperson_request"]) }).parse(d))
  .handler(async ({ data }) => { const r = await trafficClient().rpc("lot_guest_track", { _session: data.session, _kind: data.kind }); return { ok: r.data === true }; });

export const lotGuestOptOut = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ session: secret }).parse(d))
  .handler(async ({ data }) => { await trafficClient().rpc("lot_guest_opt_out", { _session: data.session }); return { ok: true }; });

/** Verified shopper only: attach this visit and chat to one lead at this store. The database re-checks the confirmed email and returns only "saved". */
export const lotGuestAttach = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ session: secret, chat: secret.nullable(), firstName: z.string().trim().min(1).max(80), phone: z.string().trim().max(40), marketing: z.boolean(), action: z.enum(["none", "salesperson", "test_drive", "price", "availability"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("lot_guest_attach", { _session: data.session, _chat: data.chat as string, _first_name: data.firstName, _phone: data.phone, _marketing: data.marketing, _action: data.action });
    if (r.error) throw new Error(/first name|phone number|already saved|Too many|expired|Verify your email|not set up/i.test(r.error.message) ? r.error.message : "Your conversation could not be saved. Please try again.");
    return { saved: true };
  });
