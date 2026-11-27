import { describe, it, expect } from "vitest";
import { hasFeature, normalizePackage, BASE_ASSIGNMENT_ENABLED, BASE_PREVIEW_NAV } from "@/lib/packages/packages";
describe("packages", () => {
  it("unconfigured tenants stay premium", () => { expect(normalizePackage(null)).toBe("premium"); expect(hasFeature(undefined, "voice_ai")).toBe(true); });
  it("base denies premium perks and theme switcher", () => {
    for (const f of ["sales_desk","theme_switcher","vehicle_qr_ai","walkaround","take_dave","voice_ai","website_ai","autonomous_followup","ai_deals","service_ai","auction_ai","premium_modules"] as const) expect(hasFeature("independent_base", f)).toBe(false);
  });
  it("base allows basic tools", () => { for (const n of BASE_PREVIEW_NAV) expect(hasFeature("independent_base", n.feature)).toBe(true); });
  it("base assignment locked", () => expect(BASE_ASSIGNMENT_ENABLED).toBe(false));
});
