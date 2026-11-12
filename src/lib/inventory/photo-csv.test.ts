import { describe, expect, it } from "vitest";
import { HILINE_PHOTO_DEALERSHIP as id, reviewPhotoCsv } from "./photo-csv";
const vehicle = { id: "vehicle-1", dealership_id: id, vin: null, stock_number: "A1" };
const existing = [vehicle];
const csv = (value: string) => `DealerID,Stock #,Photos\nHiLineMotors,A1,${value}`;
const check = (text: string, separator = "single") => reviewPhotoCsv(text, ["Photos"], separator, existing, id, true);
describe("HiLine local photo review", () => {
  it("counts selected photo URLs without importing or approving unknown hosts", () => {
    const r = check(csv("https://images.example.com/one.jpg|https://images.example.com/two.jpg"), "|");
    expect(r.matched).toBe(1); expect(r.urls).toBe(2); expect(r.approved).toBe(0); expect(r.imported).toBe(0); expect(r.downloadEnabled).toBe(false);
  });
  it("requires an actual selected photo column, not an inferred zero", () => {
    expect(() => reviewPhotoCsv(csv(""), [], "single", existing, id, false)).toThrow(/Select the actual/);
    expect(check(csv("")).urls).toBe(0);
  });
  it("rejects private hosts, IPs, HTTP and credential URLs", () => {
    const r = check(csv("https://127.0.0.1/a|https://localhost/a|http://public.example/a|https://u:p@public.example/a|https://a.internal/a|https://[::1]/a"), "|");
    expect(r.rejected).toBe(6); expect(r.urls).toBe(0);
  });
  it("rejects mixed or missing DealerID and other dealerships", () => {
    expect(() => check(csv("").replace("HiLineMotors", "Other"))).toThrow(/exact DealerID/);
    expect(() => check("Stock #,Photos\nA1,")).toThrow(/exact DealerID/);
    expect(() => reviewPhotoCsv(csv(""), ["Photos"], "single", existing, "other", true)).toThrow(/HiLine-only/);
  });
  it("never matches another rooftop's stock", () => {
    const r = reviewPhotoCsv(csv("https://images.example.com/a.jpg"), ["Photos"], "single", [{ ...vehicle, dealership_id: "other" }], id, true);
    expect(r.unmatched).toBe(1); expect(r.urls).toBe(0);
  });
  it("rejects duplicate identities", () => {
    expect(() => check(csv("") + "\nHiLineMotors,A1,")).toThrow(/unique/);
  });
  it("preserves existing records and reports conflicting VIN/stock instead of matching", () => {
    const before = JSON.stringify(existing); check(csv("https://images.example.com/a.jpg")); expect(JSON.stringify(existing)).toBe(before);
    const r = reviewPhotoCsv("DealerID,VIN,Stock #,Photos\nHiLineMotors,1HGCM82633A004352,A1,https://images.example.com/a.jpg", ["Photos"], "single", [{ ...vehicle, vin: "1HGCM82633A004353" }], id, true);
    expect(r.conflicts).toBe(1); expect(r.matched).toBe(0);
  });
});