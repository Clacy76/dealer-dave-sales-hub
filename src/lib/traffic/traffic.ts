/** Digital Lot Traffic: pure rules shared by the guest page, the server checks and the management screen. */
export const GUEST_SOURCES = ["vehicle_qr", "showroom_qr", "lanyard_qr"] as const;
export type GuestSource = (typeof GUEST_SOURCES)[number];
export const SOURCE_LABEL: Record<GuestSource, string> = { vehicle_qr: "Vehicle QR", showroom_qr: "Showroom QR", lanyard_qr: "Lanyard QR" };
export const GUEST_MODES = ["strict", "progressive", "open"] as const;
export type GuestMode = (typeof GUEST_MODES)[number];
export const MODE_HELP: Record<GuestMode, string> = {
  strict: "Guests verify their email before any chat.",
  progressive: "Guests chat right away, then are asked to save the conversation after the limit below.",
  open: "Guests chat without being asked to verify, up to the chat's own length limit.",
};
export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 30;
export type GuestPolicy = { mode: GuestMode; limit: number };
export const DEFAULT_POLICY: GuestPolicy = { mode: "progressive", limit: DEFAULT_LIMIT };

export const clampLimit = (n: unknown) => { const v = Math.round(Number(n)); return Number.isFinite(v) ? Math.min(MAX_LIMIT, Math.max(1, v)) : DEFAULT_LIMIT; };
export function readPolicy(raw: unknown): GuestPolicy {
  const o = (raw ?? {}) as Record<string, unknown>;
  const mode = (GUEST_MODES as readonly string[]).includes(String(o["mode"])) ? (o["mode"] as GuestMode) : "progressive";
  return { mode, limit: clampLimit(o["limit"] ?? DEFAULT_LIMIT) };
}

/** A request D.A.V.E. cannot finish for someone unidentified: the save prompt is offered before answering it. */
const PERSONAL = /\b(test[- ]?drive|appointment|schedule|book|reserve|hold (it|this|the)|put (it|this) on hold|call me|text me|email me|my (payment|credit|trade)|quote me|out[- ]the[- ]door for me)\b|\b(prueba de manejo|cita|agendar|reservar|apartar|ll[aá]meme|mi (pago|cr[eé]dito|intercambio))\b/i;
export const isPersonalizedAction = (message: string) => PERSONAL.test(message);

export type GateDecision = "chat" | "verify_first" | "save_prompt";
/**
 * What a guest may do next. `replies` is the number of completed D.A.V.E. replies in this chat.
 * Verified shoppers are never gated here; the existing verified rules apply to them.
 */
export function gateDecision(policy: GuestPolicy, replies: number, verified: boolean, message = ""): GateDecision {
  if (verified) return "chat";
  if (policy.mode === "strict") return "verify_first";
  if (policy.mode === "open") return "chat";
  if (replies >= policy.limit) return "save_prompt";
  return isPersonalizedAction(message) ? "save_prompt" : "chat";
}

const TOPICS: [string, RegExp][] = [
  ["price", /\b(price|cost|how much|discount|deal|precio|cu[aá]nto|descuento)\b/i],
  ["payment", /\b(payment|monthly|down payment|pago|mensual|enganche)\b/i],
  ["financing", /\b(financ\w*|apr|interest|credit|loan|lease|cr[eé]dito|inter[eé]s|pr[eé]stamo)\b/i],
  ["trade", /\b(trade|trade-in|appraisal|intercambio|tasaci[oó]n)\b/i],
  ["test_drive", /\b(test[- ]?drive|drive it|prueba de manejo)\b/i],
  ["availability", /\b(available|in stock|still here|hold|disponible|existencia)\b/i],
  ["features", /\b(feature|seat|tow|mpg|mileage|engine|color|warranty|carplay|equip\w*|asiento|motor|garant[ií]a)\b/i],
];
/** Topic tags only. The question text itself stays in the chat transcript, never in the traffic events. */
export const questionTopics = (message: string) => TOPICS.filter(([, re]) => re.test(message)).map(([t]) => t);

export type GuestSession = {
  id: string; source: string; visit_number: number; started_at: string; last_seen_at: string; engaged_ms: number; questions: number; vehicles_viewed: number;
  gate_shown_at: string | null; salesperson_requested_at: string | null; customer_id: string | null;
};
export const LIVE_WINDOW_MS = 5 * 60 * 1000;
export const isLive = (s: Pick<GuestSession, "last_seen_at">, now: number) => now - new Date(s.last_seen_at).getTime() < LIVE_WINDOW_MS;
export const isReturning = (s: Pick<GuestSession, "visit_number">) => s.visit_number > 1;
export const isIdentified = (s: Pick<GuestSession, "customer_id">) => !!s.customer_id;

/** Why a guest counts as high interest. Every reason comes from something recorded; two or more make it "high". */
export function interestReasons(s: GuestSession, topics: readonly string[] = []): { high: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (s.salesperson_requested_at) reasons.push("Asked for a salesperson");
  if (s.visit_number > 1) reasons.push(`Came back (visit ${s.visit_number})`);
  if (s.questions >= 3) reasons.push(`Asked ${s.questions} questions`);
  if (s.vehicles_viewed >= 2) reasons.push(`Looked at ${s.vehicles_viewed} vehicles`);
  if (s.engaged_ms >= 3 * 60 * 1000) reasons.push(`Stayed ${Math.round(s.engaged_ms / 60000)} min`);
  if (s.gate_shown_at) reasons.push("Reached the save-conversation prompt");
  const buying = topics.filter((t) => ["price", "payment", "financing", "trade", "test_drive"].includes(t));
  if (buying.length) reasons.push(`Asked about ${[...new Set(buying)].map((t) => t.replace("_", " ")).join(", ")}`);
  return { high: !!s.salesperson_requested_at || reasons.length >= 2, reasons };
}

export function engagedLabel(ms: number) {
  if (ms < 1000) return "Under 1 sec";
  const sec = Math.round(ms / 1000);
  return sec < 60 ? `${sec} sec` : `${Math.floor(sec / 60)} min ${sec % 60} sec`;
}

export type Funnel = { label: string; count: number; pct: number }[];
export function funnel(t: { sessions: number; viewed_vehicle: number; asked: number; gate: number; save_started: number; identified: number }): Funnel {
  const steps: [string, number][] = [["Opened a QR link", t.sessions], ["Viewed a vehicle", t.viewed_vehicle], ["Asked D.A.V.E. a question", t.asked], ["Shown the save prompt", t.gate], ["Started saving", t.save_started], ["Verified lead", t.identified]];
  return steps.map(([label, count]) => ({ label, count, pct: t.sessions ? Math.round((count / t.sessions) * 100) : 0 }));
}
