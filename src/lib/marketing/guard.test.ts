import { describe, it, expect } from "vitest";
import { checkDraft, blocking } from "./guard";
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
