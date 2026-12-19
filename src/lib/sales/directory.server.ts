// Server-only: the single bounded Google Maps business lookup behind the internal Sales directory search.
import {
  attachExistingLeads,
  buildDirectoryRequest,
  parseGoogleDealerships,
  type DirectoryResult,
  type DirectorySearchInput,
  type ExistingDirectoryLead,
} from "./directory";

export type SalesRole = "rep" | "manager" | null;
// Structural view of the caller-scoped client; the real client and test doubles both satisfy it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DirectoryContext = { supabase: any; userId: string };
export type DirectorySearchResult =
  | { ok: true; results: DirectoryResult[]; attribution: string }
  | { ok: false; error: string };

export async function salesRole(context: DirectoryContext): Promise<SalesRole> {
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

/** One authenticated, explicit, bounded Places search; no polling, autocomplete, per-result detail calls or catalog fallback. */
export async function searchDirectory(
  data: DirectorySearchInput,
  context: DirectoryContext,
  env: { lovable: string | undefined; maps: string | undefined },
  fetchImpl: typeof fetch = fetch,
): Promise<DirectorySearchResult> {
  if (!await salesRole(context)) return { ok: false, error: "DealerIQ Sales access is required." };
  if (!env.lovable || !env.maps) return { ok: false, error: "Google Maps business search is not configured for this project. Use Add manually." };

  let response: Response;
  try {
    response = await fetchImpl("https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchText", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.lovable}`,
        "X-Connection-Api-Key": env.maps,
        "Content-Type": "application/json",
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.businessStatus,places.addressComponents",
      },
      body: JSON.stringify(buildDirectoryRequest(data)),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `Google Maps business search is unavailable: ${message.slice(0, 200)}` };
  }

  const body = await response.text();
  if (!response.ok) {
    console.error(`Sales directory search failed [${response.status}]: ${body.slice(0, 1000)}`);
    return { ok: false, error: providerError(response.status, body) };
  }

  let places;
  try { places = parseGoogleDealerships(JSON.parse(body)); }
  catch { return { ok: false, error: "Google Maps returned an unreadable business search response." }; }

  const { data: visibleLeads, error } = await context.supabase
    .from("diq_sales_prospects")
    .select("id,store_name,address_line,source_provider,source_reference")
    .limit(1000);
  if (error) return { ok: false, error: "Search completed, but saved-lead matching is unavailable. Try again before adding a result." };
  const results = attachExistingLeads(places, (visibleLeads ?? []) as ExistingDirectoryLead[])
    .map((result) => ({ ...result, companyType: data.companyType }));
  return { ok: true, results, attribution: "Business data: Google Maps" };
}
