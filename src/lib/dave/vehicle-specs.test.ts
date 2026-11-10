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
import { seatFit, roomierAlternatives, verifyWebFacts } from "./vehicle-specs";
describe("2017 Buick Regal, driver + four kids", () => {
  it("five seats exactly fit driver + 4 kids, with no spare", () => {
    expect(seatFit(5, { kids: 4 })).toEqual({ needed: 5, seats: 5, fits: true, spare: 0 });
  });
  it("another adult does not fit", () => { expect(seatFit(5, { kids: 4, adults: 1 }).fits).toBe(false); });
  it("offers only real roomier cars from inventory", () => {
    const inv = [
      { title: "2020 Dodge Durango GT", body: "SUV", seats: 7, rows: 3, link: "/v/a" },
      { title: "2019 Ford Expedition Platinum", body: "SUV", seats: 8, rows: 3, link: "/v/b" },
      { title: "2019 Cadillac CTS", body: "Sedan", seats: 5, rows: 2, link: "/v/c" },
      { title: "Unknown", body: null, seats: null, rows: null, link: "/v/d" },
    ];
    expect(roomierAlternatives(5, inv).map((o) => o.title)).toEqual(["2019 Ford Expedition Platinum", "2020 Dodge Durango GT"]);
  });
  it("unknown seat count only suggests verified three-row cars", () => {
    expect(roomierAlternatives(null, [{ title: "X", body: null, seats: 5, rows: 2, link: "" }, { title: "Y", body: null, seats: 7, rows: 3, link: "" }]).map((o) => o.title)).toEqual(["Y"]);
  });
});
describe("verifyWebFacts", () => {
  const pages = [{ url: "https://x.test/regal", text: "The 2017 Regal offers rear legroom of 37.3 inches and a trunk of 14.3 cu ft." }];
  it("keeps a value quoted from the page", () => {
    expect(verifyWebFacts([{ field: "rear legroom", value: "37.3 in", quote: "rear legroom of 37.3 inches", source_url: "https://x.test/regal" }], pages)).toHaveLength(1);
  });
  it("drops invented numbers and unquoted pages", () => {
    expect(verifyWebFacts([{ field: "rear legroom", value: "39.0 in", quote: "rear legroom of 37.3 inches", source_url: "https://x.test/regal" }], pages)).toHaveLength(0);
    expect(verifyWebFacts([{ field: "cargo", value: "20", quote: "trunk of 20 cu ft overall", source_url: "https://x.test/regal" }], pages)).toHaveLength(0);
  });
});
