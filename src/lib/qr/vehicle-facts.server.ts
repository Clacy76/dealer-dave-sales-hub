import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { publicVehicleView, vehiclePhotosVisible, type PublicVehicleView } from "./vehicle-public";
import { printedVehiclePriceApproved } from './vehicle-pricing.server';

/** Server-only: the same public-safe vehicle view the QR page shows (price only if public, approved photos only). */
export async function qrVehicleFacts(token: string): Promise<PublicVehicleView | null> {
  const a = supabaseAdmin as any;
  const { data: v } = await a.from("vehicles").select("id, dealership_id, public_token, year, make, model, trim_level, vin, stock_number, mileage, price, msrp, exterior_color, interior_color, condition, status, engine, transmission, drivetrain, fuel_type, listed_options, public_visible, missing_since").eq("public_token", token).maybeSingle();
  if (!v) return null;
  const { data: dealership } = await a.from('dealerships').select('deleted_at').eq('id', v.dealership_id).maybeSingle();
  if (!dealership || dealership.deleted_at) return null;
  const priceApproved = await printedVehiclePriceApproved(token, v);
  if (!vehiclePhotosVisible(v)) return publicVehicleView(v, [], priceApproved);
  const { count } = await a.from("vehicle_photos").select("id", { count: "exact", head: true }).eq("vehicle_id", v.id).eq("approved", true);
  return publicVehicleView(v, Array.from({ length: count ?? 0 }, () => ""), priceApproved);
}
