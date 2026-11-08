import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isQrToken, safeTarget } from "./safe-target";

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
    return { found: true, target: safeTarget(row.target_url), title: row.vehicle_title ?? "", dealer: row.dealership_name ?? "", available: Boolean(row.available) };
  });
