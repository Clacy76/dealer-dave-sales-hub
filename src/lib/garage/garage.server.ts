import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { garagePrice, readGarageRows, type GarageCard, type GarageState } from "./garage";

const FIELDS = "id, dealership_id, public_token, year, make, model, trim_level, vin, stock_number, mileage, price, msrp, exterior_color, interior_color, condition, status, engine, transmission, drivetrain, fuel_type, listed_options, public_visible, missing_since, source_photo_urls";

export type GarageExtra = { price: number | null; photo: string | null; mileage: number | null };
/** Today's public-safe price, mileage and first approved photo for the given saved cars, by public link token. Callers pass only cars their shopper owns. */
export async function garageExtras(live: { token: string; state: GarageState }[]): Promise<Map<string, GarageExtra>> {
  if (!live.length) return new Map();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { publicVehicleView, vehiclePhotosVisible } = await import("@/lib/qr/vehicle-public");
  const { vehicleFeedPhotos } = await import("@/lib/qr/vehicle-feed-photos");
  const { printedVehiclePriceApproved } = await import("@/lib/qr/vehicle-pricing.server");
  const a = supabaseAdmin as any;
  const { data: vehicles } = await a.from("vehicles").select(FIELDS).in("public_token", live.map((x) => x.token));
  const byToken = new Map<string, Record<string, unknown>>(((vehicles ?? []) as Record<string, unknown>[]).map((v) => [String(v["public_token"]), v]));
  const visible = [...byToken.values()].filter((v) => vehiclePhotosVisible(v));
  const first = new Map<string, string>();
  if (visible.length) {
    const { data: photos } = await a.from("vehicle_photos").select("vehicle_id, dealership_id, storage_path, position").in("vehicle_id", visible.map((v) => v["id"])).eq("approved", true).order("position");
    for (const p of (photos ?? []) as Record<string, unknown>[]) {
      const id = String(p["vehicle_id"]), path = p["storage_path"];
      if (first.has(id) || typeof path !== "string" || !path.startsWith(`${String(p["dealership_id"])}/${id}/`) || path.includes("..")) continue;
      first.set(id, path);
    }
  }
  const extra = new Map<string, GarageExtra>();
  await Promise.all(live.map(async (row) => {
    const v = byToken.get(row.token);
    if (!v) return;
    try {
      const approved = await printedVehiclePriceApproved(row.token, v);
      const path = vehiclePhotosVisible(v) ? first.get(String(v["id"])) : undefined;
      const signed = path ? (await a.storage.from("vehicle-photos").createSignedUrl(path, 3600)).data?.signedUrl : null;
      const view = publicVehicleView(v, [], approved);
      extra.set(row.token, { price: garagePrice(row.state, view.price), photo: typeof signed === "string" ? signed : vehicleFeedPhotos(v)[0] ?? null, mileage: view.mileage != null && view.mileage > 0 ? view.mileage : null });
    } catch { /* the card still shows without a price or photo */ }
  }));
  return extra;
}

/**
 * The caller's own saved cars (read as the caller through `garage_list`, which re-checks the confirmed email), then today's
 * public-safe price and first approved photo for exactly those cars, using the same rules as the public vehicle page.
 */
export async function listGarage(sb: SupabaseClient<Database>, store: string | null): Promise<GarageCard[]> {
  const r = await sb.rpc("garage_list", { _token: store as string });
  if (r.error) throw new Error(r.error.message);
  const rows = readGarageRows(r.data);
  const live = rows.filter((x) => x.state !== "removed");
  if (!live.length) return rows.map((x) => ({ ...x, price: null, photo: null, mileage: null }));
  const extra = await garageExtras(live);
  return rows.map((x) => ({ ...x, price: extra.get(x.token)?.price ?? null, photo: extra.get(x.token)?.photo ?? null, mileage: extra.get(x.token)?.mileage ?? null }));
}
