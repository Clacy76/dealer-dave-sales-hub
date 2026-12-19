// DealerIQ Sales: partner companies (business-development prospects). Pure, client-safe helpers.
// Partner companies are separate from dealerships, showroom customers and finance applications.

export const PARTNER_CATEGORIES = [
  { id: "crm", label: "CRM" }, { id: "dms", label: "DMS" }, { id: "fi", label: "F&I agencies / technology" },
  { id: "warranty", label: "Warranty" }, { id: "lender", label: "Automotive lenders" }, { id: "floorplan", label: "Floorplan" },
  { id: "inventory", label: "Inventory / merchandising" }, { id: "website", label: "Websites" }, { id: "marketing", label: "Marketing" },
  { id: "auction", label: "Auctions" }, { id: "vehicle_history", label: "Vehicle history" }, { id: "reconditioning", label: "Reconditioning" },
  { id: "training", label: "Training / consulting" }, { id: "service_tech", label: "Service technology" }, { id: "association", label: "Associations" },
  { id: "tax_services", label: "Tax services" }, { id: "gps", label: "GPS / theft protection" }, { id: "recruiting", label: "Recruiting" },
  { id: "insurance", label: "Insurance" }, { id: "signage", label: "Signage" }, { id: "other", label: "Not categorized" },
] as const;
export type PartnerCategory = (typeof PARTNER_CATEGORIES)[number]["id"];
export const categoryLabel = (id: string) => PARTNER_CATEGORIES.find((c) => c.id === id)?.label ?? id;

export const PARTNER_REGIONS = [
  { id: "unknown", label: "Region not confirmed" }, { id: "us", label: "United States" }, { id: "canada", label: "Canada" },
  { id: "europe", label: "Europe" }, { id: "latam", label: "Latin America" }, { id: "apac", label: "Asia-Pacific" },
  { id: "international", label: "International (country not confirmed)" },
] as const;
export type PartnerRegion = (typeof PARTNER_REGIONS)[number]["id"];
export const regionLabel = (id: string) => PARTNER_REGIONS.find((c) => c.id === id)?.label ?? id;

export const SIZE_TIERS = [
  { id: "unknown", label: "Size unknown" }, { id: "small", label: "Small" }, { id: "mid", label: "Mid-size" },
  { id: "large", label: "Large" }, { id: "enterprise", label: "Enterprise" },
] as const;
export type SizeTier = (typeof SIZE_TIERS)[number]["id"];
export const sizeLabel = (id: string) => SIZE_TIERS.find((c) => c.id === id)?.label ?? id;

/** Partnership pipeline. "Active" is a stage a person sets; nothing here asserts an existing relationship. */
export const PARTNER_STAGES = [
  { id: "research", label: "Research" }, { id: "qualified", label: "Qualified" }, { id: "outreach", label: "Outreach" },
  { id: "meeting", label: "Meeting" }, { id: "pilot", label: "Pilot" }, { id: "agreement", label: "Agreement" },
  { id: "active", label: "Active" }, { id: "closed", label: "Closed" },
] as const;
export type PartnerStage = (typeof PARTNER_STAGES)[number]["id"];
export const partnerStageLabel = (id: string) => PARTNER_STAGES.find((c) => c.id === id)?.label ?? id;

export const PARTNER_SOURCES: Record<string, string> = {
  starter_research: "Starter Research (company name only; not a verified partner or contact)",
  manual: "Added manually",
  csv_import: "CSV import",
};

/** Mirrors public.diq_sales_company_key in the database. */
export function companyKey(name: string): string {
  return name.toLowerCase().replace(/\b(incorporated|inc|llc|ltd|corp|corporation|company|co)\b\.?/g, "").replace(/[^a-z0-9]+/g, "");
}

const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
/** "https://www.Example.com/about" -> "example.com". Returns null when the value is not a plain company domain. */
export function normalizeDomain(raw: string | null | undefined): string | null {
  let v = (raw ?? "").trim().toLowerCase();
  if (!v) return null;
  v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/^www\./, "");
  v = (v.split(/[/?#]/)[0] ?? "").replace(/:\d+$/, "").replace(/\.$/, "");
  if (v.includes("@")) return null;
  return DOMAIN.test(v) ? v : null;
}
export const websiteFromDomain = (domain: string | null) => (domain ? `https://${domain}` : null);

export type CatalogEntry = { key: string; name: string; category: PartnerCategory; region: PartnerRegion; family?: string };

export const STARTER_SOURCE_LABEL = "Starter Research";
export const STARTER_SOURCE_NOTE = "Named in Curtis's CRM Partnership Strategy conversation and global report excerpts. Company name only: no website, size, revenue or contact was researched. Not the full 91-entry file.";
export const STARTER_SOURCE_DATE = "2026-12-19";

/**
 * Possible corporate-family overlap, for a person to review. These are never merged or treated as one account automatically,
 * and each note is unverified until someone confirms it with the company.
 */
const FAMILY: Record<string, string> = {
  "Dealertrack": "Cox Automotive", "vAuto": "Cox Automotive", "HomeNet": "Cox Automotive", "Xtime": "Cox Automotive", "Manheim": "Cox Automotive", "NextGear Capital": "Cox Automotive",
  "Westlake Financial": "Westlake", "Westlake Flooring": "Westlake", "DealerCenter": "Westlake",
  "OPENLANE": "OPENLANE", "AFC": "OPENLANE",
  "ACV Auctions": "ACV", "MAX Digital": "ACV",
  "APCO Holdings": "APCO", "EasyCare": "APCO",
};
export const familyNote = (family: string | undefined) => family ? `Possible ${family} corporate family (unverified). Review before treating as one account.` : null;

const group = (category: PartnerCategory, names: string[], region: PartnerRegion = "unknown"): CatalogEntry[] =>
  names.map((name) => { const family = FAMILY[name]; return { key: companyKey(name), name, category, region, ...(family ? { family } : {}) }; });

/** Company names only. Research candidates: never a partner, a verified contact or someone eligible to email. */
export const STARTER_CATALOG: readonly CatalogEntry[] = [
  ...group("crm", ["AutoRaptor", "Momentum CRM", "DealerPeak", "DealerCX", "Selly Automotive", "TECOBI", "Space Auto", "TheCRM", "ProMax", "DriveCentric"]),
  ...group("dms", ["Frazer Computing", "Wayne Reaves Software", "AutoMatrix", "Comsoft", "AutoManager", "DealerCenter", "Tekion", "CDK", "Keyloop", "Pinewood.AI"]),
  ...group("other", ["AutoTrade24", "DealerUp", "SancesTurbo", "Orbitsys"], "international"),
  ...group("fi", ["Innovative F&I Services", "DealerRX", "GSFSGroup", "Darwin Automotive", "MenuMetric", "RouteOne", "Dealertrack"]),
  ...group("warranty", ["Elite Warranty", "EasyCare", "GWC Warranty", "APCO Holdings", "Protective Asset Protection", "JM&A Group", "AUL", "Portfolio", "Zurich", "Assurant"]),
  ...group("lender", ["Westlake Financial", "Credit Acceptance", "Global Lending Services", "Santander Consumer USA"]),
  ...group("floorplan", ["NextGear Capital", "AFC", "Westlake Flooring", "Floorplan Xpress"]),
  ...group("inventory", ["DealerSync", "HomeNet", "vAuto", "MAX Digital", "Dealer Specialties", "DealerVision", "iDealerServices", "AutoUpLink Tech", "AutoSweet", "Spyne", "Impel"]),
  ...group("website", ["Dealer eProcess", "DealerOn", "Dealer Inspire", "DealerFire", "AutoRevo"]),
  ...group("marketing", ["Force Marketing", "Stream Companies", "PureCars", "Lotlinx", "Marketing by Zip"]),
  ...group("auction", ["Manheim", "OPENLANE", "ACV Auctions", "America's Auto Auction"]),
  ...group("vehicle_history", ["CARFAX", "AutoCheck"]),
  ...group("reconditioning", ["Dent Wizard", "Xzilon", "ECP", "Odor Doctors"]),
  ...group("training", ["Joe Verde Group", "Automotive Training Network", "DealerPro Training", "NCM Associates", "David Lewis & Associates", "Kain Automotive"]),
  ...group("service_tech", ["Xtime", "AutoPoint", "myKaarma", "AutoVitals"]),
  ...group("association", ["NIADA", "TIADA", "NADA"]),
  ...group("tax_services", ["TaxMax"]),
  ...group("gps", ["PassTime", "GoldStar", "Spireon", "LoJack"]),
  ...group("recruiting", ["Hireology", "Automotive Personnel"]),
];

export type PartnerFilters = { q: string; category: string; region: string; size: string; stage: string; owner: string };
export const EMPTY_PARTNER_FILTERS: PartnerFilters = { q: "", category: "", region: "", size: "", stage: "", owner: "" };

/** Words such as "lender" or "warranty" match the category as well as the company name. */
const matchesText = (q: string, parts: (string | null | undefined)[]) => {
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const hay = parts.filter(Boolean).join(" ").toLowerCase();
  const squashed = hay.replace(/[^a-z0-9]+/g, "");
  return terms.every((t) => hay.includes(t) || squashed.includes(t.replace(/[^a-z0-9]+/g, "")));
};

export function searchCatalog(f: PartnerFilters, catalog: readonly CatalogEntry[] = STARTER_CATALOG): CatalogEntry[] {
  // Starter Research has no size, stage or owner, so those filters only match "unknown" / nothing.
  if (f.stage || f.owner || (f.size && f.size !== "unknown")) return [];
  return catalog.filter((c) => (!f.category || c.category === f.category) && (!f.region || c.region === f.region)
    && matchesText(f.q, [c.name, categoryLabel(c.category), c.category, regionLabel(c.region), c.family]));
}

export type SavedPartnerLite = { id: string; name: string; name_key: string; domain: string | null; category: string; region: string; size_tier: string; stage: string; owner_id: string | null; website?: string | null; family_note?: string | null };
export function filterSaved<T extends SavedPartnerLite>(rows: readonly T[], f: PartnerFilters): T[] {
  return rows.filter((p) => (!f.category || p.category === f.category) && (!f.region || p.region === f.region) && (!f.size || p.size_tier === f.size)
    && (!f.stage || p.stage === f.stage) && (!f.owner || (f.owner === "none" ? !p.owner_id : p.owner_id === f.owner))
    && matchesText(f.q, [p.name, p.domain, p.website, categoryLabel(p.category), p.category, regionLabel(p.region), p.family_note]));
}

// ---------- CSV import preview ----------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = ""; if (row.some((c) => c.trim() !== "")) rows.push(row); row = [];
    } else cell += ch;
  }
  row.push(cell); if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const HEADER_ALIASES: Record<string, "name" | "domain" | "category" | "region" | "size" | "notes"> = {
  company: "name", name: "name", companyname: "name", vendor: "name",
  domain: "domain", website: "domain", url: "domain", site: "domain",
  category: "category", type: "category", segment: "category",
  region: "region", geography: "region", country: "region",
  size: "size", sizetier: "size", tier: "size",
  notes: "notes", note: "notes",
};
/** Columns that look like personal contact data are refused: company import only. */
const PERSONAL_HEADERS = /^(email|e-mail|contact|contactname|contactemail|phone|mobile|firstname|lastname|fullname)$/;

function matchOption(raw: string, options: readonly { id: string; label: string }[]): string | null {
  const v = raw.trim().toLowerCase(); if (!v) return null;
  const sq = v.replace(/[^a-z0-9]+/g, "");
  return options.find((o) => o.id === v || o.id.replace(/_/g, "") === sq || o.label.toLowerCase() === v || o.label.toLowerCase().replace(/[^a-z0-9]+/g, "") === sq)?.id ?? null;
}

export type ImportRow = {
  line: number; name: string; key: string; domain: string | null; category: PartnerCategory; region: PartnerRegion; size: SizeTier; notes: string;
  issues: string[]; duplicateOf: { kind: "saved" | "file"; label: string; id?: string } | null; catalogMatch: CatalogEntry | null; importable: boolean;
};
export type ImportPreview = { rows: ImportRow[]; fileIssues: string[]; importable: number };
export const MAX_IMPORT_ROWS = 200;

export function previewPartnerCsv(text: string, saved: readonly SavedPartnerLite[], catalog: readonly CatalogEntry[] = STARTER_CATALOG): ImportPreview {
  const table = parseCsv(text); const fileIssues: string[] = [];
  const header = table[0];
  if (!header) return { rows: [], fileIssues: ["The file is empty."], importable: 0 };
  const cols = header.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9-]+/g, ""));
  const index: Partial<Record<"name" | "domain" | "category" | "region" | "size" | "notes", number>> = {};
  cols.forEach((c, i) => { const k = HEADER_ALIASES[c]; if (k && index[k] === undefined) index[k] = i; });
  const personal = cols.filter((c) => PERSONAL_HEADERS.test(c));
  if (personal.length) fileIssues.push(`Ignored personal contact columns (${personal.join(", ")}). This import takes companies only; add work contacts one at a time with their source.`);
  if (index.name === undefined) return { rows: [], fileIssues: [...fileIssues, "No company name column found. Use a header named Company or Name."], importable: 0 };
  let body = table.slice(1);
  if (body.length > MAX_IMPORT_ROWS) { fileIssues.push(`Only the first ${MAX_IMPORT_ROWS} rows are previewed.`); body = body.slice(0, MAX_IMPORT_ROWS); }
  const savedByKey = new Map(saved.map((s) => [s.name_key, s])); const savedByDomain = new Map(saved.filter((s) => s.domain).map((s) => [s.domain!, s]));
  const catalogByKey = new Map(catalog.map((c) => [c.key, c]));
  const seenKey = new Map<string, number>(); const seenDomain = new Map<string, number>();
  const get = (r: string[], k: keyof typeof index) => (index[k] === undefined ? "" : (r[index[k]!] ?? "").trim());
  const rows = body.map((r, i): ImportRow => {
    const line = i + 2; const issues: string[] = [];
    const name = get(r, "name").slice(0, 200); const key = companyKey(name);
    if (!key) issues.push("Missing company name");
    const rawDomain = get(r, "domain"); const domain = normalizeDomain(rawDomain);
    if (rawDomain && !domain) issues.push(`Website "${rawDomain.slice(0, 60)}" is not a company domain; left blank`);
    const rawCat = get(r, "category"); const cat = matchOption(rawCat, PARTNER_CATEGORIES) as PartnerCategory | null;
    if (rawCat && !cat) issues.push(`Category "${rawCat.slice(0, 40)}" not recognized; set to Not categorized`);
    const rawRegion = get(r, "region"); const region = (/^(us|usa|united states)$/i.test(rawRegion) ? "us" : matchOption(rawRegion, PARTNER_REGIONS)) as PartnerRegion | null;
    if (rawRegion && !region) issues.push(`Region "${rawRegion.slice(0, 40)}" not recognized; left as not confirmed`);
    const rawSize = get(r, "size"); const size = matchOption(rawSize, SIZE_TIERS) as SizeTier | null;
    if (rawSize && !size) issues.push(`Size "${rawSize.slice(0, 40)}" not recognized; left as unknown`);
    let duplicateOf: ImportRow["duplicateOf"] = null;
    const savedHit = (key && savedByKey.get(key)) || (domain && savedByDomain.get(domain)) || null;
    if (savedHit) duplicateOf = { kind: "saved", label: `Already saved as ${savedHit.name}`, id: savedHit.id };
    else {
      const first = (key && seenKey.get(key)) || (domain && seenDomain.get(domain)) || null;
      if (first) duplicateOf = { kind: "file", label: `Same company as row ${first}` };
    }
    if (key && !seenKey.has(key)) seenKey.set(key, line);
    if (domain && !seenDomain.has(domain)) seenDomain.set(domain, line);
    return { line, name, key, domain, category: cat ?? "other", region: region ?? "unknown", size: size ?? "unknown", notes: get(r, "notes").slice(0, 2000), issues, duplicateOf,
      catalogMatch: (key && catalogByKey.get(key)) || null, importable: !!key && !duplicateOf };
  });
  return { rows, fileIssues, importable: rows.filter((r) => r.importable).length };
}

// ---------- Contacts ----------
export const CONTACT_SOURCES = [
  { id: "", label: "Source not recorded" }, { id: "company_website", label: "Company website" }, { id: "referral", label: "Referral" },
  { id: "event", label: "Event / trade show" }, { id: "inbound", label: "They contacted us" }, { id: "existing_relationship", label: "Existing relationship" }, { id: "other", label: "Other (explain in note)" },
] as const;
export const CONTACT_PERMISSIONS = [
  { id: "unknown", label: "Not recorded" }, { id: "business_role", label: "Relevant business role" }, { id: "existing_relationship", label: "Existing relationship" },
  { id: "requested_contact", label: "Asked to be contacted" }, { id: "opted_in", label: "Opted in to marketing" },
] as const;
export const CONTACT_ELIGIBILITY = [
  { id: "unreviewed", label: "Not reviewed" }, { id: "eligible", label: "Reviewed: may be emailed" }, { id: "not_eligible", label: "Reviewed: do not email" },
] as const;
export const optionLabel = (options: readonly { id: string; label: string }[], id: string) => options.find((o) => o.id === id)?.label ?? id;
