import { describe, it, expect } from "vitest";
import { checkDraft, blocking, copyBlockReason, isOfferPost, promoActive, type GuardFacts } from "./guard";
import { allowedActions } from "./channels";
const f = { prices: [28995], bannedPhrases: ["guaranteed approval"], dealerPhone: "(214) 555-0100", promotionTexts: [] };

describe("marketing guard", () => {
  it("allows the listed vehicle price", () => expect(blocking(checkDraft("Only $28,995 this week", "facebook", f))).toBe(false));
  it("blocks a price not in inventory", () => expect(checkDraft("Now $19,999!", "facebook", f).map((x) => x.code)).toContain("price"));
  it("blocks APR and monthly payment claims", () => {
    expect(blocking(checkDraft("0.9% APR available", "instagram", f))).toBe(true);
    expect(blocking(checkDraft("Just $299/mo", "instagram", f))).toBe(true);
  });
  it("blocks banned phrases", () => expect(checkDraft("Guaranteed approval for all", "x", f).some((x) => x.code === "banned")).toBe(true));
  it("blocks a non-dealer phone number", () => expect(checkDraft("Text Maria at 972-555-1234", "facebook", f).some((x) => x.code === "pii")).toBe(true));
  it("allows the dealership phone", () => expect(checkDraft("Call 214-555-0100", "facebook", f).some((x) => x.code === "pii")).toBe(false));
  it("warns TikTok needs real video", () => expect(checkDraft("Walkaround", "tiktok", f).some((x) => x.code === "video")).toBe(true));
});

describe("approval rules", () => {
  const rep = { manager: false, repSelfApprovePersonal: false };
  it("rep cannot approve their own submitted post by default", () => expect(allowedActions({ status: "submitted", scope: "personal", author: true }, rep)).not.toContain("approve"));
  it("rep can self-approve personal posts only when the dealer allows it", () => {
    expect(allowedActions({ status: "submitted", scope: "personal", author: true }, { ...rep, repSelfApprovePersonal: true })).toContain("approve");
    expect(allowedActions({ status: "submitted", scope: "official", author: true }, { ...rep, repSelfApprovePersonal: true })).not.toContain("approve");
  });
  it("managers approve official posts", () => expect(allowedActions({ status: "submitted", scope: "official", author: false }, { manager: true, repSelfApprovePersonal: false })).toContain("approve"));
  it("drafts cannot be published directly", () => expect(allowedActions({ status: "draft", scope: "personal", author: true }, { manager: true, repSelfApprovePersonal: true })).not.toContain("mark_published"));
});

describe("approved-offer rules", () => {
  const promo = { title: "Family appreciation", details: "$500 off any new Volkswagen for employees and their families.", disclaimer: "See dealer for details. Ends soon." };
  const withPromo = { ...f, promotion: promo, promotionSelected: true };
  const gone = { ...f, promotion: null, promotionSelected: true };
  const good = `Big news this week!\n${promo.details}\n${promo.disclaimer}`;
  const codes = (t: string, facts: GuardFacts = f) => checkDraft(t, "facebook", facts).map((x) => x.code);

  it("blocks an unapproved $500 employee/family deal", () => {
    const flags = checkDraft("Ask me about our $500 employee/family deal", "facebook", f);
    expect(flags.map((x) => x.code)).toContain("offer_unapproved");
    expect(blocking(flags)).toBe(true);
  });
  it.each(["Ask about our employee discount", "Take 10% off today", "Factory rebate available", "Employee pricing for everyone", "Family discount this weekend", "Save $750 now", "Fleet pricing for your business", "Get $300 off", "Cash back on every model"])("blocks an offer claim with no promotion: %s", (t) => expect(codes(t)).toContain("offer_unapproved"));
  it("blocks a refer-to-dealer employee perk with no amount and no promotion", () => expect(codes("See your dealer for employee program details")).toContain("offer_unapproved"));
  it("still allows a no-offer awareness post", () => {
    expect(checkDraft("Thinking about trading in? Ask D.A.V.E. about your trade.", "facebook", f)).toEqual([]);
    expect(isOfferPost("Ask D.A.V.E. about your trade.", null)).toBe(false);
  });
  it("blocks an expired, revoked or other-dealership promotion", () => {
    expect(promoActive({ starts_on: null, ends_on: "2026-12-20" }, "2026-12-21")).toBe(false);
    expect(promoActive({ starts_on: "2026-12-22", ends_on: null }, "2026-12-21")).toBe(false);
    expect(promoActive({ starts_on: "2026-12-01", ends_on: "2026-12-21" }, "2026-12-21")).toBe(true);
    expect(codes(good, gone)).toContain("offer_ineligible");
    expect(blocking(checkDraft(good, "facebook", gone))).toBe(true);
  });
  it("still blocks APR and payments, with or without a promotion", () => {
    expect(codes(`${good}\nPlus 1.9% APR`, withPromo)).toContain("finance");
    expect(codes("0% APR for 60 months")).toContain("finance");
    expect(codes(`$299/mo lease special\n${promo.disclaimer}`, { ...withPromo, promotion: { ...promo, details: "$299/mo lease special" } })).toContain("finance");
  });
  it("accepts exact approved wording and disclosure, but only for manager review", () => {
    const flags = checkDraft(good, "facebook", withPromo);
    expect(blocking(flags)).toBe(false);
    expect(flags.map((x) => x.code)).toEqual(["offer_review"]);
    expect(copyBlockReason({ status: "draft", offer: true, flags })).toMatch(/manager has to approve/);
    expect(copyBlockReason({ status: "submitted", offer: true, flags })).not.toBeNull();
    expect(copyBlockReason({ status: "approved", offer: true, flags })).toBeNull();
    for (const scope of ["personal", "official"] as const) {
      expect(allowedActions({ status: "submitted", scope, author: true, offer: true }, { manager: false, repSelfApprovePersonal: true })).not.toContain("approve");
      expect(allowedActions({ status: "submitted", scope, author: false, offer: true }, { manager: true, repSelfApprovePersonal: false })).toContain("approve");
    }
  });
  it("rejects reworded offers, a missing disclosure, invented amounts, added eligibility and stacking", () => {
    expect(codes(`$500 off new VWs for employees!\n${promo.disclaimer}`, withPromo)).toContain("offer_wording");
    expect(codes(promo.details, withPromo)).toContain("offer_disclosure");
    expect(codes(`${good}\nSave $1,000 more this weekend`, withPromo)).toContain("offer_extra");
    expect(codes(`${good}\nAlso $750 for teachers`, withPromo)).toContain("price");
    expect(codes(`${good}\nMilitary pricing too`, withPromo)).toContain("offer_extra");
    expect(codes(`${good}\nCombine with any other coupon`, withPromo)).toContain("offer_stacking");
  });
  it("needs re-review after an edit or a promotion change", () => {
    // Edits happen only as a draft, which cannot be copied or published until a manager approves again.
    expect(allowedActions({ status: "draft", scope: "personal", author: true, offer: true }, { manager: false, repSelfApprovePersonal: true })).toEqual(["submit"]);
    // An approved post whose promotion was reworded, switched off or expired fails the recheck at schedule, publish and copy.
    const reworded = checkDraft(good, "facebook", { ...withPromo, promotion: { ...promo, details: "$250 off any new Volkswagen." } });
    expect(blocking(reworded)).toBe(true);
    expect(copyBlockReason({ status: "approved", offer: true, flags: reworded })).not.toBeNull();
    expect(copyBlockReason({ status: "approved", offer: true, flags: checkDraft(good, "facebook", gone) })).not.toBeNull();
  });
  it("manual copy cannot bypass the offer checks, and non-offer posts copy as before", () => {
    const manual = "My own deal: $500 off for family";
    const flags = checkDraft(manual, "facebook", f);
    expect(copyBlockReason({ status: "approved", offer: isOfferPost(manual, null), flags })).not.toBeNull();
    expect(copyBlockReason({ status: "draft", offer: false, flags: [] })).toBeNull();
  });
  it("leaves ordinary self-approval of non-offer personal posts unchanged", () => expect(allowedActions({ status: "submitted", scope: "personal", author: true }, { manager: false, repSelfApprovePersonal: true })).toContain("approve"));
});
