// Public business-directory search helpers. No private contact data is requested or stored.
import { z } from "zod";

export const DIRECTORY_SOURCE = "Google Maps";
export const DIRECTORY_PROVIDER = "google_maps";

export type DealershipSearchKind = "all" | "independent" | "franchise";

export type DealershipSearchInput = {
  keyword: string;
  location: string;
  kind: DealershipSearchKind;
};

/** What the rep is looking for. "dealership" is the default and keeps the original search unchanged. */
export const COMPANY_TYPES = [
  { id: "dealership", label: "Dealerships", short: "Dealership" },
  { id: "finance", label: "Finance / lenders (incl. floorplan)", short: "Finance / lender" },
  { id: "warranty_fi", label: "Warranty / F&I", short: "Warranty / F&I" },
  { id: "crm_dms", label: "CRM / DMS", short: "CRM / DMS" },
  { id: "other_vendor", label: "Other dealership vendors", short: "Dealership vendor" },
] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number]["id"];
const COMPANY_TYPE_IDS = COMPANY_TYPES.map((t) => t.id) as [CompanyType, ...CompanyType[]];
export const companyTypeLabel = (id: string | null | undefined) => COMPANY_TYPES.find((t) => t.id === id)?.short ?? "Dealership";

/** Category-intent phrases: each names the dealer-facing business, never a generic consumer term such as "finance". */
const VENDOR_INTENT: Record<Exclude<CompanyType, "dealership">, string> = {
  finance: "auto dealer finance company or dealer floorplan lender",
  warranty_fi: "vehicle service contract and F&I products provider for car dealerships",
  crm_dms: "automotive dealership CRM or DMS software company",
  other_vendor: "automotive dealership vendor or supplier",
};

export const DirectorySearchSchema = z.object({
  keyword: z.string().trim().max(160),
  location: z.string().trim().min(2).max(120),
  kind: z.enum(["all", "independent", "franchise"]),
  companyType: z.enum(COMPANY_TYPE_IDS).default("dealership"),
});
export type DirectorySearchInput = z.infer<typeof DirectorySearchSchema>;

/** Vendor searches keep the same "near <city/ZIP>" location clause as dealership searches. */
export function buildVendorQuery(input: { keyword: string; location: string; companyType: Exclude<CompanyType, "dealership"> }): string {
  const keyword = input.keyword.trim();
  return `${keyword ? `${keyword} ` : ""}${VENDOR_INTENT[input.companyType]} near ${input.location.trim()}`;
}

/** The provider request body. Only dealership searches carry Google's car_dealer type filter. */
export function buildDirectoryRequest(input: DirectorySearchInput): Record<string, unknown> {
  const base = { pageSize: 10, languageCode: "en", regionCode: "US" };
  return input.companyType === "dealership"
    ? { textQuery: buildDealershipQuery(input), ...base, includedType: "car_dealer" }
    : { textQuery: buildVendorQuery({ keyword: input.keyword, location: input.location, companyType: input.companyType }), ...base };
}

export type DirectoryDealership = {
  placeId: string;
  name: string;
  address: string;
  city: string | null;
  state: string | null;
  phone: string | null;
  website: string | null;
  mapsUrl: string | null;
};

export type DirectoryResult = DirectoryDealership & { existingProspectId?: string; companyType?: CompanyType };

export type ExistingDirectoryLead = {
  id: string;
  store_name: string;
  address_line: string | null;
  source_provider: string | null;
  source_reference: string | null;
};

export function buildDealershipQuery(input: DealershipSearchInput): string {
  const keyword = input.keyword.trim();
  const location = input.location.trim();
  const business = input.kind === "independent"
    ? "independent used car dealership"
    : input.kind === "franchise"
      ? "franchise new and used car dealership"
      : "used car dealership";
  return `${keyword ? `${keyword} ` : ""}${business} near ${location}`;
}

export function normalizeBusinessText(value: string): string {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Place ID is authoritative; name-only matching is deliberately forbidden for franchise rooftops. */
export function sameDirectoryDealership(place: DirectoryDealership, lead: ExistingDirectoryLead): boolean {
  if (lead.source_provider === DIRECTORY_PROVIDER && lead.source_reference === place.placeId) return true;
  return !!lead.address_line
    && normalizeBusinessText(lead.store_name) === normalizeBusinessText(place.name)
    && normalizeBusinessText(lead.address_line) === normalizeBusinessText(place.address);
}

export function safeBusinessWebsite(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString().slice(0, 1000) : null;
  } catch {
    return null;
  }
}

type AddressComponent = { longText?: string; shortText?: string; types?: string[] };
export type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  businessStatus?: string;
  addressComponents?: AddressComponent[];
};

const component = (parts: AddressComponent[], type: string) => parts.find((p) => p.types?.includes(type));

export function parseGoogleDealerships(payload: unknown): DirectoryDealership[] {
  const places = (payload as { places?: GooglePlace[] } | null)?.places;
  if (!Array.isArray(places)) return [];
  return places.flatMap((place) => {
    if (place.businessStatus === "CLOSED_PERMANENTLY" || place.businessStatus === "CLOSED_TEMPORARILY") return [];
    const placeId = place.id?.trim();
    const name = place.displayName?.text?.trim();
    const address = place.formattedAddress?.trim();
    if (!placeId || !name || !address) return [];
    const parts = place.addressComponents ?? [];
    const city = component(parts, "locality")?.longText
      ?? component(parts, "sublocality_level_1")?.longText
      ?? component(parts, "administrative_area_level_3")?.longText
      ?? null;
    const state = component(parts, "administrative_area_level_1")?.shortText ?? null;
    const phone = typeof place.nationalPhoneNumber === "string" && place.nationalPhoneNumber.trim()
      ? place.nationalPhoneNumber.trim().slice(0, 80)
      : null;
    return [{
      placeId: placeId.slice(0, 300),
      name: name.slice(0, 200),
      address: address.slice(0, 500),
      city,
      state,
      phone,
      website: safeBusinessWebsite(place.websiteUri),
      mapsUrl: safeBusinessWebsite(place.googleMapsUri),
    }];
  });
}

export function attachExistingLeads(places: DirectoryDealership[], leads: ExistingDirectoryLead[]): DirectoryResult[] {
  return places.map((place) => {
    const match = leads.find((lead) => sameDirectoryDealership(place, lead));
    return match ? { ...place, existingProspectId: match.id } : place;
  });
}
