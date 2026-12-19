import { describe, expect, it, vi } from "vitest";
import { buildDirectoryRequest, buildVendorQuery, DirectorySearchSchema } from "./directory";
import { searchDirectory } from "./directory.server";

const env = { lovable: "test-lovable", maps: "test-maps" };
const place = { id: "p1", displayName: { text: "Example Auto Finance" }, formattedAddress: "1 Main St, Plano, TX 75024, USA" };

function ctx(role: string | null, leads: unknown[] = [], leadError: unknown = null) {
  const limit = vi.fn().mockResolvedValue({ data: leads, error: leadError });
  const select = vi.fn(() => ({ limit }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn().mockResolvedValue({ data: role, error: null });
  return { supabase: { rpc, from }, userId: "user-1", from, rpc };
}
const okFetch = (payload: unknown = { places: [place] }) => vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const bodyOf = (f: ReturnType<typeof vi.fn>) => JSON.parse((f.mock.calls[0]?.[1] as { body: string }).body) as Record<string, unknown>;

describe("Sales directory search input", () => {
  it("defaults to dealerships and rejects unknown company types, missing locations and oversized keywords", () => {
    expect(DirectorySearchSchema.parse({ keyword: "", location: "Plano, TX", kind: "all" }).companyType).toBe("dealership");
    expect(() => DirectorySearchSchema.parse({ keyword: "", location: "Plano, TX", kind: "all", companyType: "restaurants" })).toThrow();
    expect(() => DirectorySearchSchema.parse({ keyword: "", location: " ", kind: "all", companyType: "finance" })).toThrow();
    expect(() => DirectorySearchSchema.parse({ keyword: "x".repeat(161), location: "75024", kind: "all", companyType: "finance" })).toThrow();
  });

  it("builds dealer-facing vendor queries that always carry the chosen city or ZIP", () => {
    expect(buildVendorQuery({ keyword: "", location: "Plano, TX", companyType: "finance" })).toBe("auto dealer finance company or dealer floorplan lender near Plano, TX");
    expect(buildVendorQuery({ keyword: "GAP", location: "75024", companyType: "warranty_fi" })).toBe("GAP vehicle service contract and F&I products provider for car dealerships near 75024");
    expect(buildVendorQuery({ keyword: "", location: "75024", companyType: "crm_dms" })).toContain("dealership CRM or DMS software");
    expect(buildVendorQuery({ keyword: "", location: "75024", companyType: "other_vendor" })).toMatch(/dealership vendor.* near 75024$/);
  });

  it("keeps the dealership request unchanged and never forces the car_dealer filter on vendors", () => {
    expect(buildDirectoryRequest({ keyword: "Toyota", location: "75024", kind: "franchise", companyType: "dealership" })).toEqual({
      textQuery: "Toyota franchise new and used car dealership near 75024", pageSize: 10, includedType: "car_dealer", languageCode: "en", regionCode: "US",
    });
    const vendor = buildDirectoryRequest({ keyword: "", location: "75024", kind: "franchise", companyType: "crm_dms" });
    expect(vendor).not.toHaveProperty("includedType");
    expect(vendor["pageSize"]).toBe(10);
    expect(String(vendor["textQuery"])).not.toContain("franchise");
  });
});

describe("Sales directory search access and provider handling", () => {
  it("refuses a caller without a Sales role before any provider request", async () => {
    const c = ctx(null); const f = okFetch();
    expect(await searchDirectory({ keyword: "", location: "75024", kind: "all", companyType: "finance" }, c, env, f)).toEqual({ ok: false, error: "DealerIQ Sales access is required." });
    expect(f).not.toHaveBeenCalled();
    expect(c.from).not.toHaveBeenCalled();
  });

  it("fails when role verification errors instead of searching", async () => {
    const c = ctx("rep"); c.rpc.mockResolvedValue({ data: null, error: { message: "boom" } }); const f = okFetch();
    await expect(searchDirectory({ keyword: "", location: "75024", kind: "all", companyType: "finance" }, c, env, f)).rejects.toThrow("Could not verify DealerIQ Sales access.");
    expect(f).not.toHaveBeenCalled();
  });

  it("makes exactly one provider request for a rep's vendor search and tags results with the searched type", async () => {
    const c = ctx("rep", [{ id: "lead-1", store_name: "Other", address_line: null, source_provider: "google_maps", source_reference: "p1" }]); const f = okFetch();
    const out = await searchDirectory({ keyword: "floorplan", location: "Plano, TX", kind: "all", companyType: "finance" }, c, env, f);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0]?.[0])).toBe("https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchText");
    expect(bodyOf(f)).toEqual({ textQuery: "floorplan auto dealer finance company or dealer floorplan lender near Plano, TX", pageSize: 10, languageCode: "en", regionCode: "US" });
    expect(out).toEqual({ ok: true, attribution: "Business data: Google Maps", results: [expect.objectContaining({ placeId: "p1", companyType: "finance", existingProspectId: "lead-1", phone: null, website: null })] });
    expect(c.from).toHaveBeenCalledWith("diq_sales_prospects");
  });

  it("still sends the car_dealer filter for a manager's dealership search", async () => {
    const f = okFetch();
    const out = await searchDirectory({ keyword: "", location: "75024", kind: "independent", companyType: "dealership" }, ctx("manager"), env, f);
    expect(bodyOf(f)["includedType"]).toBe("car_dealer");
    expect(out.ok && out.results[0]?.companyType).toBe("dealership");
  });

  it("reports missing configuration, rate limits and provider failures without a catalog fallback", async () => {
    const input = { keyword: "", location: "75024", kind: "all" as const, companyType: "other_vendor" as const };
    const f = okFetch();
    expect(await searchDirectory(input, ctx("rep"), { lovable: undefined, maps: undefined }, f)).toMatchObject({ ok: false, error: expect.stringContaining("not configured") });
    expect(f).not.toHaveBeenCalled();
    const limited = vi.fn(async () => new Response("slow down", { status: 429 })) as unknown as typeof fetch;
    expect(await searchDirectory(input, ctx("rep"), env, limited)).toEqual({ ok: false, error: "Google Maps business search is temporarily rate-limited. Wait a moment and try again." });
    const down = vi.fn(async () => { throw new Error("network down"); }) as unknown as typeof fetch;
    expect(await searchDirectory(input, ctx("rep"), env, down)).toEqual({ ok: false, error: "Google Maps business search is unavailable: network down" });
    const blocked = vi.fn(async () => new Response(JSON.stringify({ error: { details: [{ reason: "API_KEY_SERVICE_BLOCKED" }] } }), { status: 403 })) as unknown as typeof fetch;
    expect(await searchDirectory(input, ctx("rep"), env, blocked)).toMatchObject({ ok: false, error: expect.stringContaining("Places API (New)") });
  });

  it("withholds results when saved-lead matching fails, so a duplicate cannot be added blind", async () => {
    const out = await searchDirectory({ keyword: "", location: "75024", kind: "all", companyType: "crm_dms" }, ctx("rep", [], { message: "rls" }), env, okFetch());
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("saved-lead matching is unavailable") });
  });
});
