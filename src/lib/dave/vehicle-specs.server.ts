import { parseVpic, type SpecSheet } from "./vehicle-specs";

/** Server-only: cached verified spec sheet for a vehicle (NHTSA vPIC by VIN). Returns null if VIN missing or lookup fails. */
export async function vehicleSpecSheet(token: string): Promise<SpecSheet | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const a = supabaseAdmin as any;
  const { data: veh } = await a.from("vehicles").select("id, vin").eq("public_token", token).maybeSingle();
  const vehicleId: string | undefined = veh?.id; const vin: string | null = veh?.vin ?? null;
  if (!vehicleId || !vin || !/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin)) return null;
  const { data: c } = await a.from("vehicle_spec_sheets").select("vin, specs").eq("vehicle_id", vehicleId).maybeSingle();
  if (c && c.vin === vin.toUpperCase()) return c.specs as SpecSheet;
  try {
    const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin.toUpperCase())}?format=json`, { signal: AbortSignal.timeout(6000), redirect: "error" });
    if (!r.ok) return null;
    const row = ((await r.json()) as { Results?: Record<string, unknown>[] }).Results?.[0];
    if (!row || !/^0\b/.test(String(row["ErrorCode"] ?? row["ErrorText"] ?? ""))) return null;
    const sheet = parseVpic(row);
    await a.from("vehicle_spec_sheets").upsert({ vehicle_id: vehicleId, vin: vin.toUpperCase(), source: "nhtsa_vpic", specs: sheet, fetched_at: new Date().toISOString() });
    return sheet;
  } catch (e) { console.error("spec sheet", e instanceof Error ? e.message : e); return null; }
}
