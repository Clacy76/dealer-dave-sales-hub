import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isQrToken } from "./safe-target";
import { publicVehicleView, vehiclePhotosVisible, type PublicVehicleView } from "./vehicle-public";
import { vehicleFeedPhotos } from './vehicle-feed-photos';

/** Public: safe fields by permanent token; printed retail approval remains separate from photos and public display. */
export const qrVehicleDetails = createServerFn({ method: "GET" })
  .inputValidator((i: { token: string }) => ({ token: String(i?.token ?? "").slice(0, 40) }))
  .handler(async ({ data }): Promise<PublicVehicleView | null> => {
    if (!isQrToken(data.token)) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const a = supabaseAdmin as any;
    const { data: v } = await a.from("vehicles").select("id, dealership_id, public_token, year, make, model, trim_level, vin, stock_number, mileage, price, msrp, exterior_color, interior_color, condition, status, engine, transmission, drivetrain, fuel_type, listed_options, public_visible, missing_since, source_photo_urls").eq("public_token", data.token).maybeSingle();
    if (!v) return null;
    const { data: dl } = await a.from("dealerships").select("deleted_at").eq("id", v.dealership_id).maybeSingle();
    if (!dl || dl.deleted_at) return null; // deleted dealerships stop serving public vehicle pages
    const feedPhotos = vehicleFeedPhotos(v);
    const { printedVehiclePriceApproved } = await import('./vehicle-pricing.server');
    const priceApproved = await printedVehiclePriceApproved(data.token, v);
    if (!vehiclePhotosVisible(v)) return { ...publicVehicleView(v, [], priceApproved), photos: feedPhotos };
    const { data: photos } = await a.from("vehicle_photos").select("storage_path").eq("vehicle_id", v.id).eq("dealership_id", v.dealership_id).eq("approved", true).order("position").limit(6);
    const urls: string[] = [];
    const prefix = `${v.dealership_id}/${v.id}/`;
    for (const p of photos ?? []) { if (typeof p.storage_path !== "string" || !p.storage_path.startsWith(prefix) || p.storage_path.includes("..")) continue; const s = await a.storage.from("vehicle-photos").createSignedUrl(p.storage_path, 3600); if (s.data?.signedUrl) urls.push(s.data.signedUrl); }
    return { ...publicVehicleView(v, urls, priceApproved), photos: urls.length ? urls : feedPhotos };
  });

/** Signed-in staff test mode: only owners/store admins of THIS vehicle's dealership. RLS hides other dealers' vehicles. */
export const qrTestAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token: z.string().max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!isQrToken(data.token)) return null;
    const sb = context.supabase as any;
    const { data: v } = await sb.from("vehicles").select("id, dealership_id").eq("public_token", data.token).maybeSingle();
    if (!v) return null;
    const { data: mgr } = await sb.rpc("is_dealer_manager", { _u: context.userId, _d: v.dealership_id });
    if (!mgr) return null;
    const { data: ver } = await sb.from("dave_agent_versions").select("id").eq("dealership_id", v.dealership_id).eq("state", "published").maybeSingle();
    return { vehicleId: v.id as string, dealershipId: v.dealership_id as string, versionId: (ver?.id as string | undefined) ?? null };
  });
