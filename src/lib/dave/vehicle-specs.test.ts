import { describe, it, expect } from "vitest";
import { parseVpic } from "./vehicle-specs";
import { daveSalesPrompt } from "./sales-brain";

describe("parseVpic", () => {
  it("keeps NHTSA horsepower and airbag locations, drops blanks", () => {
    const s = parseVpic({ EngineHP: "282", AirBagLocFront: "1st Row (Driver and Passenger)", AirBagLocKnee: "Not Applicable", Doors: "" });
    expect(s.verified["horsepower (NHTSA, engine HP for this VIN)"]).toBe("282");
    expect(s.verified["front airbags"]).toBe("1st Row (Driver and Passenger)");
    expect(s.verified["knee airbags"]).toBeUndefined();
    expect(s.unknown).toContain("torque");
    expect(s.unknown).toContain("airbag count");
  });
});
describe("daveSalesPrompt", () => {
  it("uses the exact dealer name given", () => {
    expect(daveSalesPrompt("Acme Auto Plaza", "en")).toContain("for Acme Auto Plaza,");
  });
});
