// DealerIQ Sales digital cards (internal team selling DealerIQ). Pure, client-safe helpers.
import { PITCH_POINTS, SAMPLE_SHOWROOM_URL } from "./sales";

/** Printed QR always points at the stable production host, never preview/localhost. */
export const SALES_CARD_ORIGIN = "https://newlook.dealeriq.co";
export const SALES_CARD_TOKEN = /^[a-z0-9]{8,32}$/;
/** Public DealerIQ website shown on cards, badges and vCards. */
export const DEALERIQ_WEBSITE = "https://dealeriq.co";
export const salesCardPath = (token: string) => `/meet/${token}`;
export const salesCardUrl = (token: string, origin = SALES_CARD_ORIGIN) => `${origin}${salesCardPath(token)}`;

export type PublicSalesCard = { display_name: string; title: string | null; phone: string | null; email: string | null; bio: string | null; bio_es?: string | null; photo: string | null };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
/** vCard 3.0 with only the card's public fields. */
export function buildVCard(c: Pick<PublicSalesCard, "display_name" | "title" | "phone" | "email">, url: string): string {
  const name = c.display_name.trim();
  const parts = name.split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1]! : "";
  const first = parts.length > 1 ? parts.slice(0, -1).join(" ") : name;
  return [
    "BEGIN:VCARD", "VERSION:3.0",
    `N:${esc(last)};${esc(first)};;;`, `FN:${esc(name)}`, "ORG:DealerIQ",
    c.title ? `TITLE:${esc(c.title)}` : null,
    c.phone ? `TEL;TYPE=WORK,VOICE:${esc(c.phone)}` : null,
    c.email ? `EMAIL;TYPE=WORK:${esc(c.email)}` : null,
    `URL;TYPE=WORK:${esc(DEALERIQ_WEBSITE)}`, `URL:${esc(url)}`, "END:VCARD",
  ].filter(Boolean).join("\r\n") + "\r\n";
}

/** Lanyard badge sizes (inches, portrait). */
export const LANYARD_SIZES = [
  { id: "badge4x3", label: "Lanyard badge 3 × 4 in", w: 3, h: 4 },
  { id: "cr80", label: "ID card 2.125 × 3.375 in (CR80)", w: 2.125, h: 3.375 },
  // Portrait artwork as printed inside each landscape 5390 cell (cell 3.5 × 2.21875 in, rotated 90°).
  { id: "avery5390", label: "Avery 5390 – 8 per sheet / Portrait lanyard", w: 2.21875, h: 3.5 },
] as const;
export type LanyardSizeId = (typeof LANYARD_SIZES)[number]["id"];

/**
 * Avery 5390 geometry measured from Avery's official downloadable PDF template (U-0119-01, 612×792 pt):
 * cells 252 × 159.75 pt at x = 54, 306 pt and top edges 76.5 pt below the page top, pitch = cell size (no gutters).
 * Avery markets the insert as 2-1/4" × 3-1/2"; the template's printable cell is 2.21875 in tall, which we follow.
 */
export const AVERY_5390 = { pageW: 8.5, pageH: 11, cols: 2, rows: 4, cellW: 3.5, cellH: 2.21875, left: 0.75, top: 1.0625, pitchX: 3.5, pitchY: 2.21875 } as const;
export const AVERY_5390_SLOTS = AVERY_5390.cols * AVERY_5390.rows;

/** Places items on 5390 sheets, row by row, skipping the first `startSlot - 1` cells of sheet one (partly used sheet). */
export function avery5390Layout(count: number, startSlot = 1) {
  const skip = Math.min(Math.max(Math.trunc(startSlot) || 1, 1), AVERY_5390_SLOTS) - 1;
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const n = i + skip, slot = n % AVERY_5390_SLOTS, col = slot % AVERY_5390.cols, row = Math.floor(slot / AVERY_5390.cols);
    return { index: i, sheet: Math.floor(n / AVERY_5390_SLOTS), slot: slot + 1, x: AVERY_5390.left + col * AVERY_5390.pitchX, y: AVERY_5390.top + row * AVERY_5390.pitchY };
  });
}

/** System prompt for the public "Talk to D.A.I.V.E. about DealerIQ" chat: same approved claims as internal Sales D.A.I.V.E. */
export function publicSalesPrompt(rep: { display_name: string; title: string | null }, lang: "en" | "es"): string {
  return `You are D.A.I.V.E. (Dealer AI Virtual Expert), DealerIQ's assistant, talking with a dealership owner or manager who scanned ${rep.display_name}'s badge${rep.title ? ` (${rep.title})` : ""}. You explain what DealerIQ does for dealerships.
Only claim these DealerIQ capabilities:
${PITCH_POINTS.map((p) => `- ${p}`).join("\n")}
Rules: Be brief, friendly and plain (2–4 short sentences). Ask one question at a time about their store (independent or franchise, used-car volume, what bothers them about follow-up or aged units). Never invent pricing, discounts, promotions, results, customer names, integrations or features beyond the list; for pricing or anything unknown say ${rep.display_name} will answer it. You cannot book, send or schedule anything yourself; suggest tapping "Have ${rep.display_name} contact me" or calling. You may mention the sample showroom with demo data at ${SAMPLE_SHOWROOM_URL}. Never ask for passwords, payment or private customer data. You are not a car shopping assistant and have no vehicle inventory.
Reply in ${lang === "es" ? "Spanish" : "English"}.`;
}

/** Facts the server itself re-decoded from NHTSA for the "Try it on one of your cars" demo. */
export type DemoVehicle = { vin: string; year: string; make: string; model: string; trim: string; body: string; engine: string };

/** Adds the demo car to the card prompt: decoded basics only, explicit unknowns. Pure, tested. */
export function demoVehicleContext(v: DemoVehicle | null): string {
  if (!v) return "";
  const facts = [["VIN", v.vin], ["Year", v.year], ["Make", v.make], ["Model", v.model], ["Trim/series", v.trim], ["Body", v.body], ["Engine", v.engine]].filter(([, x]) => x).map(([k, x]) => `${k}: ${x}`).join("; ");
  return `
DEMO CAR: The owner scanned one of their own cars to see how D.A.I.V.E. would talk about it on their lot. NHTSA VIN-decoded facts (the only verified facts): ${facts}.
Demo rules: Show briefly how you would present this car to a shopper, then ask about the shopper's needs (who rides, daily use, towing, budget). Clearly label anything beyond the decoded facts as general model information, not this car. You do NOT know this car's installed options or packages, mileage, condition, history, price, availability or exact towing/payload rating; say so if asked and explain the dealer's real data would supply it once connected. This car is not in any inventory and nothing is saved.`;
}

export const SALES_LIVE_GREETING = {
  en: "Welcome to DealerIQ. I'm D.A.I.V.E. How can I help you?",
  es: "Bienvenido a DealerIQ. Soy D.A.I.V.E. ¿Cómo puedo ayudarle?",
} as const;

/** Exact spoken opening for card voice calls (D.A.I.V.E. said as "Dave"). Pure, tested. */
export function salesLiveOpening(lang: "en" | "es"): string {
  return `Say exactly: ${JSON.stringify(SALES_LIVE_GREETING[lang])} Pronounce D.A.I.V.E. as the name Dave. Then stop and listen. Do not add anything.`;
}

export function salesCardGreeting(rep: string, lang: "en" | "es") {
  return lang === "es"
    ? `¡Hola! Soy D.A.I.V.E., el asistente de DealerIQ. ${rep} me pidió ayudarle. ¿Su concesionario es independiente o de franquicia?`
    : `Hi! I'm D.A.I.V.E., DealerIQ's assistant. ${rep} asked me to help. Is your dealership independent or franchise?`;
}

/** Up to two initials for the photo fallback. Pure, tested. */
export function cardInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const pick = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : [parts[0]!];
  return pick.map((p) => Array.from(p)[0]!.toUpperCase()).join("");
}
/** Raw photo pick limits before resizing (phone camera originals are large). Pure, tested. */
export const CARD_PHOTO_RAW_MAX = 15 * 1024 * 1024;
export function cardPhotoProblem(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) return "Choose a photo (JPG, PNG, WebP or a phone camera picture).";
  if (file.size > CARD_PHOTO_RAW_MAX) return "That photo is over 15 MB. Choose a smaller one.";
  return null;
}
/** Fit inside a square box keeping aspect ratio; never upscale. Pure, tested. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Black Friday offer approved by Curtis on Nov 27 2026 for internal-sales cards only. Single source for page, terms and D.A.I.V.E. */
// Mirrors Curtis's existing live Stripe code DLR-BLK (read Nov 27 2026): $500 off Independent $1,499 for 6 billing months. Never edit here without re-reading the code.
export const BLACK_FRIDAY_OFFER = { regularMonthly: 1499, monthly: 999, signupFee: 0, code: "DLR-BLK", discountMonths: 6, plan: "DealerIQ Independent", endsAt: "2026-12-01T05:59:59Z" } as const;
/** Offer redeemable through Mon Nov 30 2026 11:59:59 PM America/Chicago (CST = UTC-6). */
export const blackFridayActive = (now: Date = new Date()) => now.getTime() <= Date.parse(BLACK_FRIDAY_OFFER.endsAt);
/** No payment provider is connected in DealerIQ Platform, so online checkout stays off; signups go to the rep, who confirms billing. */
export const BLACK_FRIDAY_CHECKOUT_READY = false;
export type CardCampaign = "black-friday";

/** Campaign facts D.A.I.V.E. may state, only on the Black Friday page. Pure, tested. */
export function campaignContext(c: CardCampaign | null | undefined, now: Date = new Date()): string {
  if (c !== "black-friday" || !blackFridayActive(now)) return "";
  const o = BLACK_FRIDAY_OFFER;
  return `
BLACK FRIDAY OFFER (this page only; the only prices you may state): with code ${o.code}, ${o.plan} is $${o.monthly.toLocaleString("en-US")} per month for the first ${o.discountMonths} monthly bills, then the regular $${o.regularMonthly.toLocaleString("en-US")} per month; the sign-up fee is waived ($0). Sign up by Monday, November 30, 2026 at 11:59 PM Central. Say amounts as dollars per month (e.g. "nine hundred ninety-nine dollars a month"), never as cents. Never say the $999 price lasts forever. Do not invent a contract term, trial, free website, taxes, inventory limits, guarantees or other discounts; for those say the rep will confirm in the written agreement. Online checkout isn't open yet: to sign up, the owner taps "Sign Up for $999/month" and the rep confirms billing before anything is charged.`;
}

/** Display names are never identities; this only powers the "likely duplicate" warning before saving. */
export const normCardName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function likelyDuplicateCards<T extends { user_id: string; display_name: string }>(name: string, cards: readonly T[], selfId?: string | null): T[] {
  const n = normCardName(name);
  return n ? cards.filter((c) => c.user_id !== selfId && normCardName(c.display_name) === n) : [];
}
