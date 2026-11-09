// Compliance checks for AI and human drafts. Flags block submission until fixed (server re-checks on submit).
export type GuardFacts = { prices: number[]; bannedPhrases: string[]; dealerPhone?: string | null; promotionTexts: string[]; hasRealVideo?: boolean };
export type GuardFlag = { code: string; message: string; block: boolean };

const FINANCE = /\b(\d+(\.\d+)?\s?%\s?(apr|financing|interest)|apr|guaranteed (credit|approval|financing)|everyone (is )?approved|no credit check|bad credit ok|\$\s?\d[\d,]*\s?(\/|per)\s?(mo|month))\b/i;
const MONEY = /\$\s?(\d{1,3}(,\d{3})+|\d+)(\.\d{2})?/g;
const PHONE = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;

export function checkDraft(text: string, channel: string, f: GuardFacts): GuardFlag[] {
  const out: GuardFlag[] = [];
  const lower = text.toLowerCase();
  if (FINANCE.test(text)) out.push({ code: "finance", message: "Mentions financing, APR or monthly payment. Financing claims need approved disclosures and are not allowed in AI drafts.", block: true });
  const allowedPrices = new Set(f.prices.map((p) => Math.round(p)));
  const promoText = f.promotionTexts.join(" ");
  for (const m of text.matchAll(MONEY)) {
    const n = Math.round(Number((m[1] ?? "").replace(/,/g, "")));
    if (!allowedPrices.has(n) && !promoText.includes(m[0].replace(/\s/g, ""))) out.push({ code: "price", message: `${m[0]} doesn't match a listed vehicle price or approved promotion.`, block: true });
  }
  for (const b of f.bannedPhrases) if (b && lower.includes(b.toLowerCase())) out.push({ code: "banned", message: `Uses banned phrase "${b}".`, block: true });
  const dealerDigits = (f.dealerPhone ?? "").replace(/\D/g, "").slice(-10);
  for (const m of text.matchAll(PHONE)) if (m[0].replace(/\D/g, "").slice(-10) !== dealerDigits) out.push({ code: "pii", message: `Contains a phone number (${m[0]}) that isn't the dealership's. Never post customer contact details.`, block: true });
  if (EMAIL.test(text)) out.push({ code: "pii_email", message: "Contains an email address. Confirm it's an official dealership address, never a customer's.", block: false });
  if ((channel === "tiktok" || channel === "youtube") && !f.hasRealVideo) out.push({ code: "video", message: "This channel needs a real, approved video. Only a concept exists — film it before publishing.", block: false });
  return out;
}
export const blocking = (flags: GuardFlag[]) => flags.some((x) => x.block);
