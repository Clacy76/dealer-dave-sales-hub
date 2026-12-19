import { describe, expect, it } from "vitest";
import { STARTER_CATALOG, companyKey, filterSaved, normalizeDomain, previewPartnerCsv, searchCatalog, EMPTY_PARTNER_FILTERS, type SavedPartnerLite } from "./partners";

const f = (patch: Partial<typeof EMPTY_PARTNER_FILTERS>) => ({ ...EMPTY_PARTNER_FILTERS, ...patch });
const saved = (name: string, patch: Partial<SavedPartnerLite> = {}): SavedPartnerLite => ({ id: name, name, name_key: companyKey(name), domain: null, category: "crm", region: "unknown", size_tier: "unknown", stage: "research", owner_id: "rep-1", ...patch });

describe("partner starter research", () => {
  it("finds companies by name, category word and filter", () => {
    expect(searchCatalog(f({ q: "autoraptor" })).map((c) => c.name)).toEqual(["AutoRaptor"]);
    expect(searchCatalog(f({ q: "CRM" })).map((c) => c.name)).toContain("DriveCentric");
    expect(searchCatalog(f({ q: "lender" })).map((c) => c.name)).toEqual(["Westlake Financial", "Credit Acceptance", "Global Lending Services", "Santander Consumer USA"]);
    expect(searchCatalog(f({ category: "warranty" }))).toHaveLength(10);
    expect(searchCatalog(f({ q: "westlake financial", category: "lender" }))).toHaveLength(1);
  });
  it("is names only: no website, size, revenue or contact is invented", () => {
    for (const c of STARTER_CATALOG) expect(Object.keys(c).sort().filter((k) => k !== "family")).toEqual(["category", "key", "name", "region"]);
    expect(searchCatalog(f({ size: "large" }))).toEqual([]);
    expect(searchCatalog(f({ stage: "active" }))).toEqual([]);
    expect(searchCatalog(f({ region: "international" })).map((c) => c.name)).toEqual(["AutoTrade24", "DealerUp", "SancesTurbo", "Orbitsys"]);
  });
  it("keeps possible corporate families as separate reviewable entries", () => {
    const cox = STARTER_CATALOG.filter((c) => c.family === "Cox Automotive").map((c) => c.name);
    expect(cox).toEqual(expect.arrayContaining(["Dealertrack", "vAuto", "HomeNet", "Manheim"]));
    expect(new Set(cox.map(companyKey)).size).toBe(cox.length);
    expect(STARTER_CATALOG.filter((c) => c.name === "DealerCenter")).toHaveLength(1);
  });
});

describe("company matching", () => {
  it("normalizes names and domains", () => {
    expect(companyKey("Frazer Computing, Inc.")).toBe(companyKey("frazer computing"));
    expect(companyKey("JM&A Group")).toBe("jmagroup");
    expect(normalizeDomain("https://www.Example.com/about?x=1")).toBe("example.com");
    expect(normalizeDomain("sales@example.com")).toBeNull();
    expect(normalizeDomain("not a site")).toBeNull();
    expect(normalizeDomain("")).toBeNull();
  });
  it("filters the saved directory by owner, status and size", () => {
    const rows = [saved("Alpha CRM"), saved("Beta Lending", { category: "lender", owner_id: "rep-2", stage: "meeting", size_tier: "mid", domain: "beta.example" })];
    expect(filterSaved(rows, f({ owner: "rep-2" })).map((r) => r.name)).toEqual(["Beta Lending"]);
    expect(filterSaved(rows, f({ stage: "meeting", size: "mid" }))).toHaveLength(1);
    expect(filterSaved(rows, f({ size: "unknown" })).map((r) => r.name)).toEqual(["Alpha CRM"]);
    expect(filterSaved(rows, f({ q: "beta.example" }))).toHaveLength(1);
    expect(filterSaved(rows, f({ q: "lenders" }))).toHaveLength(1);
  });
});

describe("CSV import preview", () => {
  const csv = ["Company,Website,Category,Region,Size,Email", "Example Vendor,https://www.example.com/,CRM,US,small,person@example.com", "Example Vendor Inc.,,crm,,,", "Other Co,example.com,Warranty,Mars,huge,",
    ",nowhere.example,,,,", "\"Quoted, Name\",bad site,Not a category,,,", "AutoRaptor,,CRM,,,", "Alpha CRM,,,,,"].join("\n");
  const p = previewPartnerCsv(csv, [saved("Alpha CRM")]);
  it("flags duplicates by company name and by website, in the file and against saved companies", () => {
    expect(p.rows.map((r) => r.duplicateOf?.kind ?? null)).toEqual([null, "file", "file", null, null, null, "saved"]);
    expect(p.rows[1]!.duplicateOf!.label).toBe("Same company as row 2");
    expect(p.rows[2]!.duplicateOf!.label).toBe("Same company as row 2");
  });
  it("reports row issues and refuses personal contact columns", () => {
    expect(p.fileIssues[0]).toMatch(/Ignored personal contact columns \(email\)/);
    expect(p.rows[0]).toMatchObject({ name: "Example Vendor", domain: "example.com", category: "crm", region: "us", size: "small", issues: [], importable: true });
    expect(p.rows[2]!.issues).toEqual(['Region "Mars" not recognized; left as not confirmed', 'Size "huge" not recognized; left as unknown']);
    expect(p.rows[3]).toMatchObject({ importable: false, issues: ["Missing company name"] });
    expect(p.rows[4]).toMatchObject({ name: "Quoted, Name", domain: null, category: "other", importable: true });
    expect(p.rows[5]!.catalogMatch?.name).toBe("AutoRaptor");
    expect(p.importable).toBe(3);
  });
  it("needs a company name column", () => {
    expect(previewPartnerCsv("Email,Phone\na@example.com,1", []).fileIssues.at(-1)).toMatch(/No company name column/);
  });
});
