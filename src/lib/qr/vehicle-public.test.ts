import { describe, it, expect } from "vitest";
import { publicVehicleView, parseOptions } from "./vehicle-public";
import { detailLines } from "./vehicle-public-display";
const base = { id: "secret-id", dealership_id: "secret-d", year: 2021, make: "BMW", model: "X5", trim_level: "xDrive45e", stock_number: "E36545", vin: "5UXTA6C0XM9E36545", mileage: 41000, price: 38995, msrp: null, status: "available", engine: "2.0L", listed_options: "Sunroof|Nav;Sunroof" };
describe("public vehicle view", () => {
  it('exposes the approved printed Atlas retail price without changing photo or MSRP approval', () => {
    const v = publicVehicleView({ ...base, price: 31665, msrp: 45000, public_visible: false }, ['private'], true);
    expect(v.price).toBe(31665); expect(v.msrp).toBeNull(); expect(v.photos).toEqual([]);
  });
  it('keeps missing stock and absent retail prices unknown even with printed approval', () => {
    expect(publicVehicleView({ ...base, public_visible: false, missing_since: '2026-12-10' }, [], true).price).toBeNull();
    expect(publicVehicleView({ ...base, public_visible: false, price: null }, [], true).price).toBeNull();
  });
  it("hides price unless dealer marked vehicle public", () => {
    expect(publicVehicleView({ ...base, public_visible: false }, []).price).toBeNull();
    expect(publicVehicleView({ ...base, public_visible: true }, []).price).toBe(38995);
  });
  it("never exposes internal ids", () => { expect(JSON.stringify(publicVehicleView(base, []))).not.toContain("secret"); });
  it("marks sold vehicles unavailable", () => { expect(publicVehicleView({ ...base, status: "sold" }, []).available).toBe(false); });
  it("keeps available CSV stock distinct from customer-display approval", () => {
    expect(publicVehicleView({ ...base, public_visible: false, missing_since: null }, []).available).toBe(true);
  });
  it("keeps missing stock unavailable in both details and chat facts", () => {
    const v = publicVehicleView({ ...base, public_visible: true, missing_since: '2026-12-10' }, ['approved']);
    expect(v.available).toBe(false); expect(v.photos).toEqual([]);
  });
  it.each(["sold", "hidden", "deleted", "removed", "archived"])("hides unavailable %s galleries without deleting history", status => {
    const v = publicVehicleView({ ...base, public_visible: true, status }, ["https://example.com/photo"]);
    expect(v.available).toBe(false); expect(v.photos).toEqual([]);
  });
  it("displays approved supplied photos only for publicly visible available vehicles", () => {
    expect(publicVehicleView({ ...base, public_visible: true }, ["photo"]).photos).toEqual(["photo"]);
    expect(publicVehicleView({ ...base, public_visible: false }, ["photo"]).photos).toEqual([]);
  });
  it("dedupes options and never estimates missing fields", () => {
    expect(parseOptions(base.listed_options)).toEqual(["Sunroof", "Nav"]);
    const v = publicVehicleView({ ...base, mileage: null, price: 0, public_visible: true }, []);
    expect(v.mileage).toBeNull(); expect(v.price).toBeNull();
    expect(detailLines(v).map((r) => r[0])).not.toContain("MSRP");
  });
});
