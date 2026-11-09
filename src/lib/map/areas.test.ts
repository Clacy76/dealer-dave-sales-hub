import { describe, it, expect } from "vitest";
import { zipKey, cityKey, groupLeads, areaKeysFor } from "./areas";
const L = (o: Partial<{ city: string; region: string; postal_code: string }>) => ({ city: null, region: null, postal_code: null, country: "US", ...o });
describe("opportunity map areas", () => {
  it("ZIP+4 collapses to the 5-digit ZIP", () => expect(zipKey(L({ postal_code: "78701-1234" }))).toBe("zip:US:78701"));
  it("city keys ignore case and spacing", () => expect(cityKey(L({ city: "  San  Antonio ", region: "TX" }))).toBe("city:US:san antonio|tx"));
  it("leads with no ZIP or city are unmapped, never guessed", () => {
    const r = groupLeads([L({}), L({ postal_code: "78701" })], { "zip:US:78701": { lat: 30.27, lng: -97.74, label: "Austin, TX 78701" } }, "zip");
    expect(r.unmapped).toHaveLength(1); expect(r.groups[0]!.items).toHaveLength(1);
  });
  it("a ZIP that could not be geocoded stays unmapped", () => expect(groupLeads([L({ postal_code: "00000" })], { "zip:US:00000": null }, "zip").unmapped).toHaveLength(1));
  it("city grouping merges ZIPs in the same city", () => {
    const c = { "zip:US:78701": { lat: 30.27, lng: -97.74, label: "Austin, TX 78701" }, "zip:US:78702": { lat: 30.26, lng: -97.71, label: "Austin, TX 78702" } };
    const r = groupLeads([L({ postal_code: "78701" }), L({ postal_code: "78702" })], c, "city");
    expect(r.groups).toHaveLength(1); expect(r.groups[0]!.items).toHaveLength(2);
  });
  it("only area keys are produced (no street address)", () => expect(areaKeysFor([L({ postal_code: "78701", city: "Austin", region: "TX" })])).toEqual(["zip:US:78701", "city:US:austin|tx"]));
});
