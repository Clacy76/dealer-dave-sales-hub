// Compliance checks for AI and human drafts. Flags block submission until fixed (server re-checks on submit).
// Offer phrase checks are guardrails, not exhaustive detection: a manager still reviews every offer post.
export type OfferPromo = { title: string; details: string; disclaimer: string };
export type GuardFacts = {
  prices: number[]; bannedPhrases: string[]; dealerPhone?: string | null; promotionTexts: string[]; hasRealVideo?: boolean;
  /** The selected promotion, only when it is approved, active today and belongs to this dealership. */
  promotion?: OfferPromo | null;
  /** True when the post names a promotion, even one that is no longer eligible. */
  promotionSelected?: boolean;
};
export type GuardFlag = { code: string; message: string; block: boolean };

// The payment pattern sits outside the leading \b: "$" is not a word character, so "$299/mo" after a space was never matched there.
const FINANCE = /(\b(\d+(\.\d+)?\s?%\s?(apr|financing|interest)|apr|guaranteed (credit|approval|financing)|everyone (is )?approved|no credit check|bad credit ok)|\$\s?\d[\d,]*\s?(\/|per)\s?(mo|month))\b/i;
const MONEY = /\$\s?(\d{1,3}(,\d{3})+|\d+)(\.\d{2})?/g;
const PHONE = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const OFFER: RegExp[] = [
  /\brebates?\b/gi,
  /\bdiscount(s|ed)?\b/gi,
  /\bcash\s?back\b/gi,
  /\bsavings\b/gi,
  /\bsave\s+(up\s+to\s+)?(\$\s?\d[\d,]*|\d+\s?(%|percent)|big|money|hundreds|thousands)/gi,
  /\d+(\.\d+)?\s*(%|percent)\s*(off|back|below)\b/gi,
  /\$\s?\d[\d,]*(\.\d{2})?\s+(off|back|bonus|credit|savings)\b/gi,
  /\b(employee|employer|family|friends|fleet|supplier|military|student|loyalty|first[- ]responder)s?\b[^.!?\n]{0,25}\b(pricing|prices?|deals?|perks?|offers?|specials?|programs?|bonus)\b/gi,
  /\b(below|under|at)\s+invoice\b/gi,
];
const STACK = /\b(stack(s|ed|able|ing)?|combin(e|es|ed|able)\s+with|on\s+top\s+of|in\s+addition\s+to)\b/i;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Discount, savings or eligibility wording spotted in the text. */
export function offerClaims(text: string): string[] {
  const hits = OFFER.flatMap((re) => [...text.matchAll(re)].map((m) => norm(m[0])));
  return [...new Set(hits.map((h) => h.toLowerCase()))];
}
/** A post is an offer post when it names a promotion or makes an offer claim. Offer posts always need a manager. */
export const isOfferPost = (text: string, promotionId: string | null | undefined) => !!promotionId || offerClaims(text).length > 0;
/** Approved promotions that are inside their dates today (YYYY-MM-DD). */
export const promoActive = (p: { starts_on: string | null; ends_on: string | null }, today: string) => (!p.starts_on || p.starts_on <= today) && (!p.ends_on || p.ends_on >= today);
export const postText = (p: { title: string; body: string; hashtags: string[] }) => `${p.title}\n${p.body}\n${p.hashtags.join(" ")}`;

function offerFlags(text: string, f: GuardFacts): { flags: GuardFlag[]; rest: string } {
  const promo = f.promotion ?? null;
  if (!promo) {
    if (f.promotionSelected) return { rest: text, flags: [{ code: "offer_ineligible", message: "The selected promotion is no longer approved and active for this dealership. Pick a current approved promotion, or remove the offer.", block: true }] };
    const claims = offerClaims(text);
    return { rest: text, flags: claims.length ? [{ code: "offer_unapproved", message: `Mentions an offer (“${claims.slice(0, 3).join("”, “")}”) with no approved promotion selected. Pick a current approved promotion, or remove the claim. Posts like “Ask D.A.V.E. about your trade” are fine without one.`, block: true }] : [] };
  }
  const flags: GuardFlag[] = [];
  const wording = norm(promo.details) || norm(promo.title);
  const disclaimer = norm(promo.disclaimer);
  let rest = norm(text);
  if (!wording || !rest.includes(wording)) flags.push({ code: "offer_wording", message: `The approved promotion wording must appear exactly as the manager entered it: “${wording}”.`, block: true });
  if (disclaimer && !rest.includes(disclaimer)) flags.push({ code: "offer_disclosure", message: `The approved disclosure must appear exactly as entered: “${disclaimer}”.`, block: true });
  for (const part of [wording, disclaimer, norm(promo.title)]) if (part) rest = rest.split(part).join(" ");
  const extra = offerClaims(rest);
  if (extra.length) flags.push({ code: "offer_extra", message: `Adds an offer claim that isn't in the approved promotion (“${extra.slice(0, 3).join("”, “")}”). Use only the approved wording — no added amounts or eligibility.`, block: true });
  if (STACK.test(rest)) flags.push({ code: "offer_stacking", message: "Suggests combining or stacking offers, which the approved promotion doesn't say.", block: true });
  flags.push({ code: "offer_review", message: "Uses an approved promotion. A manager must review this post before it can be copied or published.", block: false });
  return { flags, rest };
}

export function checkDraft(text: string, channel: string, f: GuardFacts): GuardFlag[] {
  const out: GuardFlag[] = [];
  const lower = text.toLowerCase();
  if (FINANCE.test(text)) out.push({ code: "finance", message: "Mentions financing, APR or monthly payment. Financing claims need approved disclosures and are not allowed in AI drafts.", block: true });
  const offer = offerFlags(text, f);
  const allowedPrices = new Set(f.prices.map((p) => Math.round(p)));
  // With an eligible promotion, amounts are allowed only inside its exact wording; anything left over must be a listed price.
  const promoText = f.promotion ? "" : f.promotionTexts.join(" ");
  for (const m of offer.rest.matchAll(MONEY)) {
    const n = Math.round(Number((m[1] ?? "").replace(/,/g, "")));
    if (!allowedPrices.has(n) && !(promoText && promoText.includes(m[0].replace(/\s/g, "")))) out.push({ code: "price", message: `${m[0]} doesn't match a listed vehicle price or approved promotion.`, block: true });
  }
  out.push(...offer.flags);
  for (const b of f.bannedPhrases) if (b && lower.includes(b.toLowerCase())) out.push({ code: "banned", message: `Uses banned phrase "${b}".`, block: true });
  const dealerDigits = (f.dealerPhone ?? "").replace(/\D/g, "").slice(-10);
  for (const m of text.matchAll(PHONE)) if (m[0].replace(/\D/g, "").slice(-10) !== dealerDigits) out.push({ code: "pii", message: `Contains a phone number (${m[0]}) that isn't the dealership's. Never post customer contact details.`, block: true });
  if (EMAIL.test(text)) out.push({ code: "pii_email", message: "Contains an email address. Confirm it's an official dealership address, never a customer's.", block: false });
  if ((channel === "tiktok" || channel === "youtube") && !f.hasRealVideo) out.push({ code: "video", message: "This channel needs a real, approved video. Only a concept exists — film it before publishing.", block: false });
  return out;
}
export const blocking = (flags: GuardFlag[]) => flags.some((x) => x.block);

/** Why publish-ready copy or download is withheld, or null when it may be handed out. Non-offer posts are unchanged. */
export function copyBlockReason(p: { status: string; offer: boolean; flags: GuardFlag[] }): string | null {
  if (!p.offer) return null;
  const blocks = p.flags.filter((x) => x.block);
  if (blocks.length) return `This offer post can't be copied for posting yet: ${blocks.map((x) => x.message).join(" ")}`;
  if (!["approved", "scheduled", "published"].includes(p.status)) return "This post makes an offer, so a manager has to approve it before it can be copied or downloaded for posting. You can keep it as a draft and keep editing.";
  return null;
}
