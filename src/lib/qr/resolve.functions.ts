import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isQrToken, safeTarget } from "./safe-target";
import { richardsonPrintedAvailable } from './native-availability';

export type QrResolution = { found: boolean; target: string | null; title: string; dealer: string; available: boolean };

export const resolveQr = createServerFn({ method: "GET" })
  .inputValidator((i: { token: string; src?: string | undefined; ref?: string | undefined }) => ({
    token: String(i.token ?? "").slice(0, 40),
    src: i.src ? String(i.src).slice(0, 40) : undefined,
    ref: i.ref ? String(i.ref).slice(0, 64) : undefined,
  }))
  .handler(async ({ data }): Promise<QrResolution> => {
    const none = { found: false, target: null, title: "", dealer: "", available: false };
    if (!isQrToken(data.token)) return none;
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const sb = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
      global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } },
    });
    const { data: rows, error } = await sb.rpc("resolve_vehicle_qr", { _token: data.token, ...(data.src ? { _source: data.src } : {}), ...(data.ref ? { _ref: data.ref } : {}) });
    const row = rows?.[0];
    if (error || !row) return none;
    const target = safeTarget(row.target_url);
    let available = Boolean(row.available);
    // The legacy resolver still treats customer-display approval as stock
    // availability. Richardson's CSV print contract deliberately separates them.
    if (!target) {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const vehicle = await supabaseAdmin.from('vehicles').select('id,dealership_id,public_token,status,missing_since').eq('public_token', data.token).eq('dealership_id', '9a8a1f4c-9214-4462-a0f4-74ce194f03f6').maybeSingle();
      if (vehicle.data) {
        const [destination, connection] = await Promise.all([
          supabaseAdmin.from('vehicle_destinations').select('vehicle_id,dealership_id,external_dealer_id,external_vehicle_id,destination_url,status,verified_at').eq('vehicle_id', vehicle.data.id).eq('dealership_id', vehicle.data.dealership_id).maybeSingle(),
          supabaseAdmin.from('print_connections').select('dealership_id,external_dealer_id,path_pattern,allowed_origin').eq('dealership_id', vehicle.data.dealership_id).maybeSingle(),
        ]);
        if (!vehicle.error && !destination.error && !connection.error) available = richardsonPrintedAvailable(data.token, vehicle.data, destination.data, connection.data) ?? available;
      }
    }
    return { found: true, target, title: row.vehicle_title ?? "", dealer: row.dealership_name ?? "", available };
  });
