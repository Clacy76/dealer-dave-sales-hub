import { describe, expect, it } from "vitest";
import { businessCardUrl } from "./card-url";
describe("permanent customer card QR destination", () => {
  it("uses the live card route, not a preview host or an internal sales card", () => {
    expect(businessCardUrl("abc12345")).toBe("https://newlook.dealeriq.co/card/abc12345");
  });
});