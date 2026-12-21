import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_LIMIT, GUEST_MODES, GUEST_SOURCES, clampLimit, type GateSource, type GuestMode, type GuestSource } from "./traffic";

/** Management screen reads. Everything runs as the signed-in person; the database shows a store's traffic to its managers only. */
export const REFRESH_MS = 15000;
export const RANGES = { "24h": { label: "Last 24 hours", hours: 24 }, "7d": { label: "Last 7 days", hours: 24 * 7 }, "30d": { label: "Last 30 days", hours: 24 * 30 } } as const;
export type RangeKey = keyof typeof RANGES;
export const SHOWS = ["live", "returning", "identified", "unconverted", "high"] as const;
export type Show = (typeof SHOWS)[number];
export type TrafficSearch = { range?: RangeKey; source?: GuestSource; show?: Show; guest?: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function trafficSearch(s: Record<string, unknown>): TrafficSearch {
  const out: TrafficSearch = {};
  const range = s["range"], source = s["source"], show = s["show"], guest = s["guest"];
  if (typeof range === "string" && range in RANGES && range !== "7d") out.range = range as RangeKey;
  if (typeof source === "string" && (GUEST_SOURCES as readonly string[]).includes(source)) out.source = source as GuestSource;
  if (typeof show === "string" && (SHOWS as readonly string[]).includes(show)) out.show = show as Show;
  if (typeof guest === "string" && uuid.test(guest)) out.guest = guest;
  return out;
}
const since = (range: RangeKey) => new Date(Date.now() - RANGES[range].hours * 3600000).toISOString();

export type Summary = { sessions: number; live: number; returning: number; identified: number; unconverted: number; viewed_vehicle: number; asked: number; gate: number; save_started: number; salesperson: number;
  by_source: Record<string, number>; /** Present only once the Service QR counting change is applied; read with readServiceTraffic. */ service?: unknown; top_vehicles: { id: string; guests: number; questions: number; title: string | null; stock: string | null; vin: string | null }[] };
export const trafficSummaryQuery = (dealershipId: string, range: RangeKey) => queryOptions({
  queryKey: ["lot-traffic", dealershipId, "summary", range], refetchInterval: REFRESH_MS,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("lot_traffic_summary", { _dealership: dealershipId, _from: since(range), _to: new Date(Date.now() + 60000).toISOString() });
    if (error) throw new Error(error.code === "42501" ? "Only managers can see lot traffic for this store." : "Lot traffic could not be loaded.");
    return data as unknown as Summary;
  },
});

const SESSION_COLS = "id, source, visit_number, started_at, last_seen_at, engaged_ms, questions, vehicles_viewed, gate_shown_at, salesperson_requested_at, customer_id, salesperson_id, first_vehicle_id, last_vehicle_id, language, identified_at";
export const PAGE = 200;
async function vehicleNames(dealershipId: string, ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((x): x is string => !!x))];
  const names = new Map<string, { title: string; stock: string | null; vin: string | null }>();
  if (!wanted.length) return names;
  const { data, error } = await supabase.from("vehicles").select("id, year, make, model, trim_level, stock_number, vin").eq("dealership_id", dealershipId).in("id", wanted);
  if (error) throw error;
  for (const v of data ?? []) names.set(v.id, { title: [v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ") || "Vehicle", stock: v.stock_number, vin: v.vin });
  return names;
}
export const trafficSessionsQuery = (dealershipId: string, f: { range: RangeKey; source?: GuestSource | undefined; show?: Show | undefined }) => queryOptions({
  queryKey: ["lot-traffic", dealershipId, "sessions", f.range, f.source ?? "", f.show ?? ""], refetchInterval: REFRESH_MS,
  queryFn: async () => {
    let q = supabase.from("lot_guest_sessions").select(SESSION_COLS).eq("dealership_id", dealershipId).gte("started_at", since(f.range));
    if (f.source) q = q.eq("source", f.source);
    if (f.show === "live") q = q.gte("last_seen_at", new Date(Date.now() - 5 * 60000).toISOString());
    if (f.show === "returning") q = q.gt("visit_number", 1);
    if (f.show === "identified") q = q.not("customer_id", "is", null);
    if (f.show === "unconverted") q = q.is("customer_id", null);
    const { data, error } = await q.order("last_seen_at", { ascending: false }).order("id").limit(PAGE);
    if (error) throw new Error("Guests could not be loaded.");
    const rows = data ?? [];
    // Service visits: the placement saved on each visit's own "open" event.
    const service = rows.filter((r) => r.source === "service_qr").map((r) => r.id);
    const placements = new Map<string, string>();
    if (service.length) {
      const opens = await supabase.from("lot_guest_events").select("session_id, detail").eq("dealership_id", dealershipId).eq("kind", "open").in("session_id", service);
      if (opens.error) throw new Error("Guests could not be loaded.");
      for (const e of opens.data ?? []) { const p = (e.detail as Record<string, unknown> | null)?.["placement"]; if (!placements.has(e.session_id)) placements.set(e.session_id, typeof p === "string" ? p : "unknown"); }
    }
    return { rows, placements, vehicles: await vehicleNames(dealershipId, rows.flatMap((r) => [r.first_vehicle_id, r.last_vehicle_id])), capped: rows.length === PAGE };
  },
});

export const trafficDetailQuery = (dealershipId: string, sessionId: string) => queryOptions({
  queryKey: ["lot-traffic", dealershipId, "guest", sessionId], refetchInterval: REFRESH_MS,
  queryFn: async () => {
    const [s, e] = await Promise.all([
      supabase.from("lot_guest_sessions").select(SESSION_COLS).eq("dealership_id", dealershipId).eq("id", sessionId).maybeSingle(),
      supabase.from("lot_guest_events").select("id, kind, vehicle_id, detail, created_at").eq("dealership_id", dealershipId).eq("session_id", sessionId).order("created_at").order("id").limit(400),
    ]);
    if (s.error || e.error) throw new Error("This guest could not be loaded.");
    if (!s.data) return null;
    const events = e.data ?? [];
    const chatIds = [...new Set(events.map((x) => (x.detail as Record<string, unknown> | null)?.["chat"]).filter((x): x is string => typeof x === "string" && uuid.test(x)))];
    const chats = chatIds.length ? await supabase.from("vehicle_chats").select("id, vehicle_title, transcript").eq("dealership_id", dealershipId).in("id", chatIds) : { data: [], error: null };
    const topics = events.flatMap((x) => { const t = (x.detail as Record<string, unknown> | null)?.["topics"]; return Array.isArray(t) ? t.filter((v): v is string => typeof v === "string") : []; });
    return { session: s.data, events, topics, vehicles: await vehicleNames(dealershipId, [s.data.first_vehicle_id, ...events.map((x) => x.vehicle_id)]),
      chats: (chats.data ?? []).map((c) => ({ id: c.id, title: c.vehicle_title, lines: (Array.isArray(c.transcript) ? c.transcript : []).flatMap((l) => { const o = l as Record<string, unknown> | null; return o && typeof o["body"] === "string" ? [{ role: o["role"] === "customer" ? "customer" as const : "dave" as const, body: o["body"] as string }] : []; }) })) };
  },
});

export type GuestSettings = { mode: GuestMode; limits: Record<GateSource, number> };
export const guestSettingsQuery = (dealershipId: string) => queryOptions({
  queryKey: ["lot-traffic", dealershipId, "settings"],
  queryFn: async (): Promise<GuestSettings> => {
    const { data, error } = await supabase.from("lot_guest_settings").select("mode, limits").eq("dealership_id", dealershipId).maybeSingle();
    if (error) throw new Error("Guest settings could not be loaded.");
    const raw = (data?.limits ?? {}) as Record<string, unknown>;
    const mode = (GUEST_MODES as readonly string[]).includes(data?.mode ?? "") ? (data!.mode as GuestMode) : "progressive";
    return { mode, limits: { vehicle_qr: clampLimit(raw["vehicle_qr"] ?? DEFAULT_LIMIT), showroom_qr: clampLimit(raw["showroom_qr"] ?? DEFAULT_LIMIT), lanyard_qr: clampLimit(raw["lanyard_qr"] ?? DEFAULT_LIMIT) } };
  },
});
export async function saveGuestSettings(dealershipId: string, s: GuestSettings) {
  const { error } = await supabase.rpc("lot_guest_settings_save", { _dealership: dealershipId, _mode: s.mode, _limits: s.limits });
  if (error) throw new Error(error.code === "42501" ? "Only a manager can change guest settings. Nothing was changed." : /whole number/.test(error.message) ? "Each limit must be a whole number from 1 to 30." : "Settings could not be saved. Nothing was changed.");
}
