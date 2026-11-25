import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  attachExistingLeads,
  buildDealershipQuery,
  DIRECTORY_PROVIDER,
  parseGoogleDealerships,
  safeBusinessWebsite,
  type ExistingDirectoryLead,
} from "./directory";

const SearchInput = z.object({
  keyword: z.string().trim().max(160),
  location: z.string().trim().min(2).max(120),
  kind: z.enum(["all", "independent", "franchise"]),
});

const OpenInput = z.object({
  placeId: z.string().trim().min(1).max(300),
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().max(120).nullable(),
  state: z.string().trim().max(80).nullable(),
  phone: z.string().trim().max(80).nullable(),
  website: z.string().trim().max(1000).nullable(),
});

type SalesRole = "rep" | "manager" | null;

async function salesRole(context: { supabase: { rpc: Function }; userId: string }): Promise<SalesRole> {
  const { data, error } = await context.supabase.rpc("diq_sales_role", { _uid: context.userId });
  if (error) throw new Error("Could not verify DealerIQ Sales access.");
  return data === "rep" || data === "manager" ? data : null;
}

function providerError(status: number, body: string): string {
  if (status === 403) {
    try {
      const details = (JSON.parse(body) as { error?: { details?: { reason?: string }[] } }).error?.details ?? [];
      const reason = details.find((d) => d.reason)?.reason;
      if (reason === "API_KEY_HTTP_REFERRER_BLOCKED") return "Google Maps business search is blocked by the server key's website restriction. The connection owner must set that server key's application restriction to None or IP addresses.";
      if (reason === "API_KEY_SERVICE_BLOCKED") return "Google Maps business search is not enabled for the connected server key. The connection owner must allow Places API (New).";
    } catch { /* fall through to the bounded provider response */ }
  }
  if (status === 429) return "Google Maps business search is temporarily rate-limited. Wait a moment and try again.";
  return `Google Maps business search failed [${status}]: ${body.slice(0, 500)}`;
}

/** One authenticated, explicit, bounded Places search; no polling, autocomplete or per-result detail calls. */
export const searchSalesDealerships = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => SearchInput.parse(input))
  .handler(async ({ data, context }) => {
    if (!await salesRole(context)) return { ok: false as const, error: "DealerIQ Sales access is required." };
    const lovable = process.env["LOVABLE_API_KEY"];
    const maps = process.env["GOOGLE_MAPS_API_KEY"];
    if (!lovable || !maps) return { ok: false as const, error: "Google Maps business search is not configured for this project. Use Add Dealership manually." };

    let response: Response;
    try {
      response = await fetch("https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchText", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${lovable}`,
          "X-Connection-Api-Key": maps,
          "Content-Type": "application/json",
          "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.businessStatus,places.addressComponents",
        },
        body: JSON.stringify({
          textQuery: buildDealershipQuery(data),
          pageSize: 10,
          includedType: "car_dealer",
          languageCode: "en",
          regionCode: "US",
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false as const, error: `Google Maps business search is unavailable: ${message.slice(0, 200)}` };
    }

    const body = await response.text();
    if (!response.ok) {
      console.error(`Sales dealership search failed [${response.status}]: ${body.slice(0, 1000)}`);
      return { ok: false as const, error: providerError(response.status, body) };
    }

    let places;
    try { places = parseGoogleDealerships(JSON.parse(body)); }
    catch { return { ok: false as const, error: "Google Maps returned an unreadable business search response." }; }

    const { data: visibleLeads, error } = await context.supabase
      .from("diq_sales_prospects")
      .select("id,store_name,address_line,source_provider,source_reference")
      .limit(1000);
    if (error) return { ok: false as const, error: "Search completed, but saved-lead matching is unavailable. Try again before adding a result." };
    const results = attachExistingLeads(places, (visibleLeads ?? []) as ExistingDirectoryLead[]);
    return { ok: true as const, results, attribution: "Business data: Google Maps" };
  });

/** The database atomically reopens an authorized match or creates a caller-owned lead. */
export const openSalesDirectoryLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => OpenInput.parse(input))
  .handler(async ({ data, context }) => {
    if (!await salesRole(context)) return { ok: false as const, error: "DealerIQ Sales access is required." };
    const website = data.website ? safeBusinessWebsite(data.website) : null;
    if (data.website && !website) return { ok: false as const, error: "The business website must use HTTP or HTTPS." };
    const { data: rows, error } = await context.supabase.rpc("diq_sales_open_directory_lead", {
      _store_name: data.name,
      _address_line: data.address,
      _city: data.city ?? "",
      _state: data.state ?? "",
      _phone: data.phone ?? "",
      _website: website ?? "",
      _source_provider: DIRECTORY_PROVIDER,
      _source_reference: data.placeId,
    });
    if (error) return { ok: false as const, error: error.message };
    const row = rows?.[0];
    if (!row) return { ok: false as const, error: "The lead could not be opened. Refresh and try again." };
    return { ok: true as const, prospectId: row.prospect_id, alreadyExists: row.already_exists };
  });
