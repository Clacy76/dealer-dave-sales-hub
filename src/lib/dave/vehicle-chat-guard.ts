/** Pure safety checks for public vehicle-QR Dave replies. Dave may only state numbers that come from the dealer's vehicle facts. */
export type ChatFacts = { year?: number | null; price: number | null; msrp: number | null; mileage: number | null };

const FALLBACK = {
  en: "I don't want to guess on that. A team member can confirm pricing, payments and financing for you. Tap \"Talk to the team\" below to leave your details.",
  es: "Prefiero no adivinar sobre eso. Un miembro del equipo puede confirmar precio, pagos y financiamiento. Toque \"Hablar con el equipo\" abajo para dejar sus datos.",
} as const;

const digits = (s: string) => s.replace(/[^0-9]/g, "");

/** Returns the reply if safe, otherwise a fallback that defers to staff. */
export function guardReply(reply: string, facts: ChatFacts, lang: "en" | "es" = "en"): string {
  const text = reply.trim();
  if (!text) return FALLBACK[lang];
  // No approvals, guarantees, booked appointments or rates.
  if (/\b(pre-?approved|approved for|guarantee[sd]?|you('| a)re approved|booked|confirmed your appointment|aprobad[oa]|garantizad[oa]|reservad[oa])\b/i.test(text)) return FALLBACK[lang];
  if (/\d+(\.\d+)?\s*%|\bAPR\b|\/\s?mo\b|per month|al mes|mensual/i.test(text)) return FALLBACK[lang];
  const allowed = new Set([facts.price, facts.msrp].filter((n): n is number => n != null).map((n) => String(Math.round(n))));
  for (const m of text.matchAll(/\$\s?[\d,]+(\.\d+)?k?/gi)) {
    if (!allowed.has(digits(m[0].replace(/\.\d+$/, "")))) return FALLBACK[lang];
  }
  return text.slice(0, 1500);
}
