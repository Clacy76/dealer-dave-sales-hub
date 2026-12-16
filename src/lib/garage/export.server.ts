import { z } from "zod";
import { EXPORT_CODE, EXPORT_VERIFIER, exportPayload, readExportRows, trustedOrigin, type ExportExtra } from "./export";
import type { GarageState } from "./garage";

/** The one trusted HarborShield 360 address, from server configuration only. Unset or malformed means the feature is off. */
export const harborShieldOrigin = () => trustedOrigin(process.env["HARBORSHIELD_ORIGIN"]);

export type ExchangeDeps = {
  origin: () => string | null;
  redeem: (code: string, verifier: string) => Promise<unknown>;
  extras: (rows: { token: string; state: GarageState }[]) => Promise<Map<string, ExportExtra>>;
};
const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const MAX_BYTES = 2048;
const Body = z.object({ code: z.string().regex(EXPORT_CODE), code_verifier: z.string().regex(EXPORT_VERIFIER) }).strict();

async function readCapped(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}

/**
 * Server-to-server exchange. The one-time code plus its PKCE verifier are the whole credential: no cookie, session or shopper identity is read,
 * every refusal looks the same, and the reply holds only the agreed vehicle fields.
 */
export async function exchangeGarage(request: Request, deps: ExchangeDeps): Promise<Response> {
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
  if (!deps.origin()) return reply(503, { error: "not_configured" });
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return reply(415, { error: "invalid_request" });
  const raw = await readCapped(request);
  if (raw === null) return reply(413, { error: "invalid_request" });
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return reply(400, { error: "invalid_request" }); }
  const body = Body.safeParse(parsed);
  if (!body.success) return reply(400, { error: "invalid_request" });
  try {
    const granted = await deps.redeem(body.data.code, body.data.code_verifier);
    if (!granted) return reply(400, { error: "invalid_grant" });
    const rows = readExportRows(granted);
    const extras = await deps.extras(rows.filter((r) => r.state !== "removed").map((r) => ({ token: r.token, state: r.state }))).catch(() => new Map<string, ExportExtra>());
    return reply(200, exportPayload(rows, extras));
  } catch { return reply(400, { error: "invalid_grant" }); }
}

export function handleGarageExchange(request: Request): Promise<Response> {
  return exchangeGarage(request, {
    origin: harborShieldOrigin,
    redeem: async (code, verifier) => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin.rpc("garage_export_redeem", { _code: code, _verifier: verifier });
      if (error) throw new Error("redeem failed");
      return data;
    },
    extras: async (rows) => (await import("./garage.server")).garageExtras(rows),
  });
}
