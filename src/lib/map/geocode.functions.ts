import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { areaKeysFor, type Point } from "./areas";

const MAX_NEW_PER_CALL = 15; // bounded billable geocodes per request; the rest resolve on the next load
const CONCURRENCY = 3;

/**
 * Returns ZIP/city centroids for the leads the caller can already see (RLS-scoped).
 * Keys are derived server-side from those rows, so this is not an open geocoding proxy.
 */
export const getAreaCentroids = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ dealershipId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("customers")
      .select("city, region, postal_code, country").eq("dealership_id", data.dealershipId)
      .or("postal_code.not.is.null,city.not.is.null").limit(5000);
    if (error) throw new Error(error.message);
    const keys = areaKeysFor(rows ?? []);
    const out: Record<string, Point | null> = {};
    if (!keys.length) return { centroids: out, pending: 0, configured: true };
    // Keys come only from RLS-visible rows; the shared cache itself is not readable by clients.
    const { supabaseAdmin: cacheDb } = await import("@/integrations/supabase/client.server");
    for (let i = 0; i < keys.length; i += 200) {
      const { data: hit } = await cacheDb.from("geo_cache").select("key, lat, lng, label, status").in("key", keys.slice(i, i + 200));
      for (const h of hit ?? []) out[h.key] = h.status === "ok" && h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng, label: h.label ?? "" } : null;
    }
    const missing = keys.filter((k) => !(k in out));
    const lovable = process.env["LOVABLE_API_KEY"]; const maps = process.env["GOOGLE_MAPS_API_KEY"];
    if (!missing.length) return { centroids: out, pending: 0, configured: true };
    if (!lovable || !maps) return { centroids: out, pending: missing.length, configured: false };

    const batch = missing.slice(0, MAX_NEW_PER_CALL);
    const results: { key: string; lat: number | null; lng: number | null; label: string | null; status: "ok" | "not_found" }[] = [];
    let denied: string | null = null;
    const work = async (key: string) => {
      const [kind, country, rest] = [key.split(":")[0], key.split(":")[1]!, key.split(":").slice(2).join(":")];
      const qs = kind === "zip"
        ? `components=${encodeURIComponent(`postal_code:${rest}|country:${country}`)}`
        : `address=${encodeURIComponent(rest.split("|").filter(Boolean).join(", "))}&components=${encodeURIComponent(`country:${country}`)}`;
      const res = await fetch(`https://connector-gateway.lovable.dev/google_maps/maps/api/geocode/json?${qs}`, { headers: { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": maps } });
      if (!res.ok) { denied = `Geocoding failed [${res.status}]: ${(await res.text()).slice(0, 200)}`; return; }
      const j = (await res.json()) as { status: string; results?: { formatted_address: string; geometry: { location: { lat: number; lng: number } } }[] };
      if (j.status === "OK" && j.results?.[0]) {
        const r = j.results[0];
        results.push({ key, lat: r.geometry.location.lat, lng: r.geometry.location.lng, label: r.formatted_address.replace(/, (USA|United States)$/, ""), status: "ok" });
      } else if (j.status === "ZERO_RESULTS") results.push({ key, lat: null, lng: null, label: null, status: "not_found" });
      else denied = `Geocoding status ${j.status}`;
    };
    for (let i = 0; i < batch.length; i += CONCURRENCY) await Promise.all(batch.slice(i, i + CONCURRENCY).map(work));
    if (results.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("geo_cache").upsert(results, { onConflict: "key", ignoreDuplicates: true });
      for (const r of results) out[r.key] = r.status === "ok" ? { lat: r.lat!, lng: r.lng!, label: r.label! } : null;
    }
    if (denied) console.error(denied);
    return { centroids: out, pending: missing.length - results.length, configured: true, error: denied };
  });
