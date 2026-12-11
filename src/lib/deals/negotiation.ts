import { isProgramLive, type Condition, type Program } from "./programs";

/** Pure rules for what D.A.I.V.E. may do on price; the dealer sets the ceiling, never the model. */
export type DaveLimits = { maxDiscountPct: number; escalationRoles: string[] };
export const DEFAULT_ESCALATION = ["sales_manager", "finance_manager", "general_sales_manager"];
const ROLE_LABEL: Record<string, string> = { owner: "owner", general_manager: "general manager", general_sales_manager: "GSM", sales_manager: "sales manager", finance_manager: "finance manager" };
export const escalationLabel = (roles: string[]) => {
  const n = (roles.length ? roles : DEFAULT_ESCALATION).map((r) => ROLE_LABEL[r] ?? r);
  return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} or ${n.at(-1)}`;
};

export type DiscountRequest = { kind: "price"; price: number } | { kind: "pct"; pct: number } | { kind: "generic" };
const money = (s: string) => { const k = /k$/i.test(s); const n = Number(s.replace(/[$,k\s]/gi, "")); return Number.isFinite(n) ? (k ? n * 1000 : n) : NaN; };

export function parseDiscountRequest(message: string): DiscountRequest | null {
  const m = message.toLowerCase();
  const pct = m.match(/(\d{1,2}(?:\.\d+)?)\s?%\s*(?:off|discount|lower|less)/) ?? m.match(/(?:discount|off) of\s*(\d{1,2}(?:\.\d+)?)\s?%/);
  if (pct?.[1]) return { kind: "pct", pct: Number(pct[1]) };
  const price = m.match(/(?:do|take|sell|give|offer|pay|for|at|accept|out the door|otd)\b[^$\d]{0,20}\$?\s?(\d{1,3}(?:,\d{3})+|\d{4,6}|\d{1,3}(?:\.\d)?k)\b/);
  if (price?.[1] && /\b(do|take|sell|offer|pay|accept|deal|would you|can you|could you|will you)\b/.test(m)) { const p = money(price[1]); if (p >= 1000) return { kind: "price", price: p }; }
  if (/\b(discount|best price|lowest price|come down|knock off|better price|negotiat|wiggle room|any deals?)\b/.test(m)) return { kind: "generic" };
  return null;
}

export type DiscountDecision = { outcome: "within"; price: number; pct: number } | { outcome: "beyond"; price: number; pct: number } | { outcome: "needs_number" } | { outcome: "no_price" };
export function discountDecision(listPrice: number | null, req: DiscountRequest, limits: DaveLimits): DiscountDecision {
  if (listPrice === null || !(listPrice > 0)) return { outcome: "no_price" };
  if (req.kind === "generic") return { outcome: "needs_number" };
  const price = req.kind === "price" ? req.price : Math.round(listPrice * (1 - req.pct / 100));
  const pct = Math.round(((listPrice - price) / listPrice) * 10000) / 100;
  const max = Math.max(0, Math.min(25, limits.maxDiscountPct || 0));
  return pct <= max + 1e-9 ? { outcome: "within", price, pct: Math.max(0, pct) } : { outcome: "beyond", price, pct };
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export function discountReply(d: DiscountDecision, listPrice: number | null, title: string, limits: DaveLimits): string {
  const who = escalationLabel(limits.escalationRoles);
  if (d.outcome === "no_price") return `This ${title} doesn't have a published price yet, so I'm bringing in our ${who} to talk numbers with you. Tap "Request team follow-up" and they'll reach out.`;
  if (d.outcome === "needs_number") return `Happy to work on it. What price do you have in mind for this ${title}? I'll check it against what the dealership lets me do.`;
  if (d.outcome === "within") return `${usd(d.price)} on this ${title} (listed at ${usd(listPrice ?? 0)}) is within what I'm allowed to work with. The team confirms the final numbers, and any financing is with approved credit and subject to lender approval. Tap "Request team follow-up" to hold it.`;
  return `${usd(d.price)} is more than I'm authorized to offer on this ${title}, so I'm escalating it to our ${who}. Tap "Request team follow-up" with your contact and they'll review your number with you directly.`;
}

/** Dealer special rates a shopper may choose to illustrate; self-reported band only narrows the list, never assigns a rate. */
export type PublicRateOption = { id: string; title: string; apr: number; termMin: number | null; termMax: number | null; minScore: number | null; condition: string; finePrint: string | null };
const BAND_TOP: Record<string, number> = { "Below 600": 599, "600–659": 659, "660–719": 719, "720+": 900 };
export function publicRateOptions(programs: Program[], today: Date, condition: Condition = "any"): PublicRateOption[] {
  return programs.filter((p) => p.kind === "special_rate" && p.apr_pct != null && isProgramLive(p, today, condition)).map((p) => ({
    id: p.id, title: p.title, apr: Number(p.apr_pct), termMin: p.term_min, termMax: p.term_max, minScore: p.min_credit_score ?? null, condition: p.vehicle_condition, finePrint: p.fine_print,
  }));
}
export function ratesForBand(options: PublicRateOption[], band: string): PublicRateOption[] {
  const top = BAND_TOP[band];
  return top === undefined ? options : options.filter((o) => o.minScore === null || top >= o.minScore);
}
