import { describe, expect, it } from "vitest";
import { isSalesNext, resetRedirect, salesAccountLink, SALES_LOGIN_URL } from "./login";

describe("internal Sales login destinations", () => {
  it("has one canonical production login returning to Sales", () => {
    expect(SALES_LOGIN_URL).toBe("https://newlook.dealeriq.co/auth?next=%2Fsales");
    expect(isSalesNext("/sales")).toBe(true);
    expect(isSalesNext("/sales/calendar")).toBe(true);
    expect(isSalesNext("/salesforce")).toBe(false);
  });
  it("keeps Sales after password recovery", () => {
    expect(resetRedirect("https://newlook.dealeriq.co", "/sales")).toBe("https://newlook.dealeriq.co/reset-password?next=%2Fsales");
  });
  it("does not send recovery to an external or looping destination", () => {
    for (const next of ["//other.test", "/auth", "/\\other.test"]) {
      expect(resetRedirect("https://newlook.dealeriq.co", next)).toBe("https://newlook.dealeriq.co/reset-password");
    }
  });
  it("keeps dealer recovery unchanged", () => {
    expect(resetRedirect("https://newlook.dealeriq.co")).toBe("https://newlook.dealeriq.co/reset-password");
  });
  it("shares first-time instructions on the production Sales entry, not an editor URL", () => {
    expect(salesAccountLink("rep@example.test")).toBe("https://newlook.dealeriq.co/auth?next=%2Fsales&mode=signup&email=rep%40example.test");
  });
});