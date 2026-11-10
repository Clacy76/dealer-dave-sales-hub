import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeScraped, safeDealerUrl, type ScrapedVehicle } from "./scrape";

const GATEWAY = "https://connector-gateway.lovable.dev/firecrawl/v2";
const schema = { type: "object", properties: { vehicles: { type: "array", items: { type: "object", properties: {
  vin: { type: "string" }, stock_number: { type: "string" }, year: { type: "number" }, make: { type: "string" }, model: { type: "string" },
  trim: { type: "string" }, body_style: { type: "string" }, price: { type: "number" }, mileage: { type: "number" },
  exterior_color: { type: "string" }, condition: { type: "string", description: "new, used or certified" }, url: { type: "string" } } } } } };

/** Reads a dealer's public inventory pages. Returns rows for review only — nothing is saved here. */
export const scrapeDealerInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: z.string().uuid(), urls: z.array(z.string().max(500)).min(1).max(5) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("can_edit_inventory", { _user_id: context.userId, _dealership_id: data.dealershipId });
    if (allowed !== true) return { ok: false as const, error: "Only owners, sales managers and inventory staff can scrape inventory." };
    const urls = data.urls.map(safeDealerUrl);
    if (urls.some((u) => !u)) return { ok: false as const, error: "Use public https website addresses only." };
    // Server-selected allowlist: only the dealership's own saved website host (and its subdomains).
    const { data: dl } = await context.supabase.from("dealerships").select("website").eq("id", data.dealershipId).maybeSingle();
    let siteHost: string | null = null;
    try { siteHost = dl?.website ? new URL(/^https?:\/\//i.test(dl.website) ? dl.website : `https://${dl.website}`).hostname.toLowerCase().replace(/^www\./, "") : null; } catch { siteHost = null; }
    if (!siteHost) return { ok: false as const, error: "Save the dealership website in settings before scraping." };
    const onSite = (u: string) => { const h = new URL(u).hostname.toLowerCase(); return h === siteHost || h.endsWith(`.${siteHost}`); };
    if (!(urls as string[]).every(onSite)) return { ok: false as const, error: `Only pages on ${siteHost} can be scraped for this dealership.` };
    const lovKey = process.env["LOVABLE_API_KEY"], fcKey = process.env["FIRECRAWL_API_KEY"];
    if (!lovKey || !fcKey) return { ok: false as const, error: "Website scraping isn't connected yet." };
    const all: ScrapedVehicle[] = []; const pages: { url: string; found: number; error?: string }[] = []; let credits = 0;
    for (const url of urls as string[]) {
      try {
        const res = await fetch(`${GATEWAY}/scrape`, { method: "POST", signal: AbortSignal.timeout(90_000),
          headers: { "content-type": "application/json", Authorization: `Bearer ${lovKey}`, "X-Connection-Api-Key": fcKey },
          body: JSON.stringify({ url, onlyMainContent: true, waitFor: 2000, formats: [{ type: "json", schema,
            prompt: "Extract every vehicle listed for sale on this page. Use only values shown on the page; leave fields empty if not shown. Never guess a VIN." }] }) });
        const text = await res.text();
        if (!res.ok) { console.error(`Firecrawl ${res.status}: ${text.slice(0, 500)}`); pages.push({ url, found: 0, error: res.status === 402 || res.status === 403 ? "Out of credits or limit reached" : `Website read failed (${res.status})` }); continue; }
        const json = JSON.parse(text) as { data?: { json?: { vehicles?: ScrapedVehicle[] }; metadata?: { creditsUsed?: number } }; json?: { vehicles?: ScrapedVehicle[] }; creditsUsed?: number };
        const list = json.data?.json?.vehicles ?? json.json?.vehicles ?? [];
        credits += json.creditsUsed ?? json.data?.metadata?.creditsUsed ?? 0;
        all.push(...list); pages.push({ url, found: list.length });
      } catch (e) { pages.push({ url, found: 0, error: e instanceof Error && e.name === "TimeoutError" ? "Timed out" : "Website read failed" }); }
    }
    return { ok: true as const, rows: normalizeScraped(all), rawCount: all.length, pages, credits };
  });
