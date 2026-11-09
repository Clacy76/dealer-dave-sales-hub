import { describe, expect, it } from "vitest";
import { normalizeScraped, safeDealerUrl, toCsv } from "./scrape";

describe("website inventory scrape", () => {
  it("keeps only vehicles with a VIN or stock number and de-duplicates", () => {
    const rows = normalizeScraped([
      { vin: "5uxta6c01m9e36545", year: "2021", make: "BMW", price: "$34,998", mileage: "45,370 mi", condition: "Pre-Owned" },
      { vin: "5UXTA6C01M9E36545", make: "BMW" },
      { make: "Mystery" },
      { stock_number: "A12", price: "Call for price" },
    ]);
    expect(rows.length).toBe(2);
    expect(rows[0]).toEqual(["5UXTA6C01M9E36545", "", "2021", "BMW", "", "", "", "34998", "45370", "", "used"]);
    expect(rows[1]?.[7]).toBe("");
  });
  it("rejects unsafe addresses", () => {
    expect(safeDealerUrl("http://dealer.com")).toBeNull();
    expect(safeDealerUrl("https://127.0.0.1/inv")).toBeNull();
    expect(safeDealerUrl("https://localhost/x")).toBeNull();
    expect(safeDealerUrl("https://www.hilinemotors.com/inventory")).toBe("https://www.hilinemotors.com/inventory");
  });
  it("produces a CSV header the importer recognizes", () => {
    expect(toCsv([]).split("\n")[0]).toBe("VIN,Stock Number,Year,Make,Model,Trim,Body Style,Price,Mileage,Color,Condition");
  });
});
