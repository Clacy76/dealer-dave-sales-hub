import { describe, expect, it } from "vitest";
import { resetRecipients, safeResetOrigin } from "./password-reset";

describe("staff password reset recipients", () => {
  it("sends to the work email and the saved recovery email", () => {
    expect(resetRecipients("gvanzant@comeseeclay.com", "gary@gmail.com")).toEqual(["gvanzant@comeseeclay.com", "gary@gmail.com"]);
  });
  it("sends only to the work email when no recovery email is saved", () => {
    expect(resetRecipients("a@dealer.com", null)).toEqual(["a@dealer.com"]);
  });
  it("does not send twice when both are the same", () => {
    expect(resetRecipients("A@dealer.com", "a@dealer.com ")).toEqual(["a@dealer.com"]);
  });
});

describe("reset link destination", () => {
  it("keeps DealerIQ and preview hosts", () => {
    expect(safeResetOrigin("https://newlook.dealeriq.co")).toBe("https://newlook.dealeriq.co");
    expect(safeResetOrigin("https://id-preview--x.lovable.app")).toBe("https://id-preview--x.lovable.app");
  });
  it("never sends reset links to other sites", () => {
    expect(safeResetOrigin("https://evil.example")).toBe("https://newlook.dealeriq.co");
    expect(safeResetOrigin("http://newlook.dealeriq.co")).toBe("https://newlook.dealeriq.co");
    expect(safeResetOrigin(undefined)).toBe("https://newlook.dealeriq.co");
  });
});
