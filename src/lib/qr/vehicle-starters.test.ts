import { describe, it, expect } from "vitest";
import { vehicleStarters } from "./vehicle-starters";
describe("vehicle starters", () => {
  it("names the exact scanned vehicle", () => expect(vehicleStarters("2019 Chevrolet Silverado 1500 RST", "en", true)[0]).toContain("2019 Chevrolet Silverado 1500 RST"));
  it("asks for price instead of asserting one when no public price", () => { const s = vehicleStarters("Car", "en", false); expect(s.some(x => /price on this/.test(x))).toBe(true); expect(s.join(" ")).not.toMatch(/\$\d/); });
  it("offers Spanish starters", () => expect(vehicleStarters("Car", "es", true)[0]).toMatch(/disponible/));
});
