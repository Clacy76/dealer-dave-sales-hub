import { describe, expect, it } from "vitest";
import { parseSetupPrefill } from "./setup-prefill";
describe("parseSetupPrefill", () => {
  it("reads a registration link", () => {
    expect(parseSetupPrefill({ setup: "1", dealer: "  Hiline   Motors ", dealer_type: "franchise", state: "tx", website: "https://hiline.example" }))
      .toEqual({ setup: true, dealer: "Hiline Motors", dealerType: "franchise", phone: undefined, website: "https://hiline.example", city: undefined, state: "TX" });
  });
  it("drops unsafe or invalid values", () => {
    const p = parseSetupPrefill({ dealer: "<script>", dealer_type: "owner", website: "javascript:alert(1)", state: "Texas" });
    expect(p.setup).toBe(false); expect(p.dealer).toBe("script"); expect(p.dealerType).toBeUndefined(); expect(p.website).toBeUndefined(); expect(p.state).toBeUndefined();
  });
});
