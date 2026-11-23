/** Pure safety checks for public vehicle-QR Dave replies. Dave may only state numbers that come from the dealer's vehicle facts. */
import { listedMoney } from './vehicle-guidance';
export type ChatFacts = { year?: number | null; price: number | null; msrp: number | null; mileage: number | null; listed?: readonly (number | null | undefined)[]; stated?: string };

const FALLBACK = {
  en: "I don't want to guess on that. A team member can confirm pricing, payments and financing for you. Tap \"Talk to the team\" below to leave your details.",
  es: "Prefiero no adivinar sobre eso. Un miembro del equipo puede confirmar precio, pagos y financiamiento. Toque \"Hablar con el equipo\" abajo para dejar sus datos.",
} as const;

const TOW_FALLBACK = {
  en: "I can't promise a towing number without the exact truck configuration: engine, axle ratio, cab, bed and tow package all matter. The team can verify a specific truck for you.",
  es: "No puedo prometer una capacidad de remolque sin la configuración exacta del camión: motor, eje, cabina, caja y paquete de remolque importan. El equipo puede verificar un camión específico.",
} as const;

const digits = (s: string) => s.replace(/[^0-9]/g, "");

/** Returns the reply if safe, otherwise a fallback that defers to staff. */
export function guardReply(reply: string, facts: ChatFacts, lang: "en" | "es" = "en"): string {
  let text = reply.trim();
  if (!text) return FALLBACK[lang];
  // Generative replies never own action outcomes. Deterministic visit replies bypass this guard only after tool execution.
  if (/\b(?:I(?:'ve| have)?|we(?:'ve| have)?|your request (?:has been|was|is))\s+(?:sent|submitted|notified|requested|booked)|\b(?:request|appointment)\s+(?:is |has been )?(?:sent|queued|confirmed)|\b(?:key|water)\s+(?:is|will be)\s+(?:on (?:its|the) way|delivered)|\b(?:you(?:'ll| will)?|we (?:can|will))\s+(?:save|get a discount)|\bdiscount (?:is|will be)\b/i.test(text)) return FALLBACK[lang];
  // No approvals, guarantees, booked appointments or rates.
  if (/\b(pre-?approved|approved for|guarantee[sd]?|you('| a)re approved|booked|confirmed your appointment|aprobad[oa]|garantizad[oa]|reservad[oa])\b/i.test(text)) return FALLBACK[lang];
  if (/\d+(\.\d+)?\s*%|\bAPR\b|\/\s?mo\b|per month|al mes|mensual/i.test(text)) return FALLBACK[lang];
  // Never promise a towing/payload capability; exact configuration must be verified.
  if (/\b(?:can|will|could|able to|rated to|is rated for|handles?|easily)\s+(?:easily\s+|definitely\s+)?(?:tow|pull|haul)\b[^.?!]*\d|\btow(?:ing)? capacity (?:of|is)\s*(?:up to\s*)?\d/i.test(text)) return TOW_FALLBACK[lang];
  if (/(?:tow(?:ing)?|payload|remolque|carga útil)[^.?!\n]*\d[\d,.]*\s*(?:lb|lbs|pounds|kg|libras)|(?:tow(?:ing)?|payload|remolque|carga útil)\s*(?:capacity|rating|máxim[oa])?\s*[:=]\s*\d/i.test(text)) return TOW_FALLBACK[lang];
  // Allowed amounts: this vehicle's facts, prices of real public inventory shown to the model, and amounts the shopper typed (budget echo).
  const money = (m: string) => { const k = /k$/i.test(m); const n = Number(m.replace(/[$,\sk]/gi, '')); return k ? n * 1000 : n; };
  const permitted = new Set([facts.price, facts.msrp, ...(facts.listed ?? [])].filter((n): n is number => n != null).map((n) => Math.round(n)));
  for (const m of (facts.stated ?? '').matchAll(/\$\s?[\d,]+(\.\d+)?k?|\b\d{1,3}k\b/gi)) { const v = money(m[0]); if (Number.isFinite(v)) permitted.add(Math.round(v)); }
  for (const m of text.matchAll(/\$\s?[\d,]+(\.\d+)?k?/gi)) {
    const value = money(m[0].replace(/\.\d+$/, ''));
    if (!Number.isFinite(value) || !permitted.has(Math.round(value))) return FALLBACK[lang];
    if (value === facts.price || value === facts.msrp || (facts.listed ?? []).includes(value)) text = text.replace(m[0], listedMoney(value));
  }
  return text.slice(0, 1500);
}
