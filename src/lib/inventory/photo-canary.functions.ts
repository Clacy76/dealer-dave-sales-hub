import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { HILINE_PHOTO_DEALERSHIP } from "./photo-csv";
import { PHOTO_BULK_INTAKE_ENABLED, PHOTO_CANARY_INTAKE_ENABLED, selectCanaryItems } from "./photo-bridge";

export const DEALERSYNC_RIGHTS_REFERENCE = "DealerSync written permission — Alex Garcia, November 13, 2026";
type Ctx = { supabase: any; userId: string };
export type CanaryItem = { id: string; jobId: string; state: string; attempts: number; error: string | null; width: number | null; height: number | null; bytes: number | null; thumb: string | null; vehicle: string; vin: string; stock: string };
export type CanaryStatus = { gates: { canary: boolean; bulk: boolean }; key: { key_id: string; label: string; registered_at: string; last_used_at: string | null } | null; authorization: { id: string; reference: string; expiresAt: string } | null; receipt: { id: string; csvHash: string; receivedAt: string; modifiedAt: string; rows: number; matched: number; unmatched: number; absent: number; urlCount: number } | null; jobs: CanaryJob[] };
export type CanaryJob = { id: string; phase: string; state: string; created_at: string; reviewed_at: string | null; items: CanaryItem[] };
type LooseRpc = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: unknown }> };

async function requireHiLineOwner(ctx: Ctx) {
  const { data } = await ctx.supabase.rpc("has_dealership_role", { _user_id: ctx.userId, _dealership_id: HILINE_PHOTO_DEALERSHIP, _roles: ["owner"] });
  if (data !== true) throw new Error("HiLine owner required");
}
async function adminRpc(name: string, args: Record<string, unknown>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = await (supabaseAdmin as unknown as LooseRpc).rpc(name, args);
  if (result.error) throw new Error("Photo operation rejected");
  return result.data;
}

/** Owner-only status read under RLS, plus short-lived private thumbnails for committed canary photos. */
export const getPhotoCanaryStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CanaryStatus> => {
    const ctx = context as unknown as Ctx;
    await requireHiLineOwner(ctx);
    const sb = ctx.supabase;
    const [key, auth, receipt, jobs] = await Promise.all([
      sb.from("photo_bridge_keys").select("key_id,label,registered_at,last_used_at").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).is("revoked_at", null).maybeSingle(),
      sb.from("photo_transfer_authorizations").select("id,rights_reference,expires_at").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).eq("active", true).gt("expires_at", new Date().toISOString()).order("verified_at", { ascending: false }).limit(1).maybeSingle(),
      sb.from("feed_delivery_receipts").select("id,content_sha256,received_at,source_modified_at,review").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).eq("status", "held").order("received_at", { ascending: false }).limit(1).maybeSingle(),
      sb.from("photo_transfer_jobs").select("id,phase,state,created_at,reviewed_at").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).order("created_at", { ascending: false }).limit(5),
    ]);
    const jobIds = (jobs.data ?? []).map((j: { id: string }) => j.id);
    const items = jobIds.length ? await sb.from("photo_transfer_items").select("id,job_id,vehicle_id,state,attempts,error_code,storage_path,width,height,byte_count").in("job_id", jobIds) : { data: [] };
    const vehicleIds = [...new Set((items.data ?? []).map((i: { vehicle_id: string }) => i.vehicle_id))];
    const vehicles = vehicleIds.length ? await sb.from("vehicles").select("id,vin,stock_number,year,make,model").in("id", vehicleIds) : { data: [] };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const withThumbs: CanaryItem[] = await Promise.all(((items.data ?? []) as any[]).map(async (i: any): Promise<CanaryItem> => {
      let thumb: string | null = null;
      if (i.state === "committed" && typeof i.storage_path === "string" && i.storage_path.startsWith(`${HILINE_PHOTO_DEALERSHIP}/`)) {
        const signed = await supabaseAdmin.storage.from("vehicle-photos").createSignedUrl(i.storage_path, 600);
        thumb = signed.data?.signedUrl ?? null;
      }
      const v = (vehicles.data ?? []).find((x: any) => x.id === i.vehicle_id);
      return { id: i.id, jobId: i.job_id, state: i.state, attempts: i.attempts, error: i.error_code, width: i.width, height: i.height, bytes: i.byte_count, thumb, vehicle: v ? `${v.year ?? ""} ${v.make ?? ""} ${v.model ?? ""}`.trim() : "", vin: v?.vin ?? "", stock: v?.stock_number ?? "" };
    }));
    const review = receipt.data?.review as { rows?: number; matched?: number; unmatched?: number; absent?: number; urlCount?: number } | undefined;
    return {
      gates: { canary: PHOTO_CANARY_INTAKE_ENABLED, bulk: PHOTO_BULK_INTAKE_ENABLED },
      key: (key.data ?? null) as { key_id: string; label: string; registered_at: string; last_used_at: string | null } | null,
      authorization: auth.data ? { id: auth.data.id, reference: auth.data.rights_reference, expiresAt: auth.data.expires_at } : null,
      receipt: receipt.data ? { id: receipt.data.id, csvHash: receipt.data.content_sha256, receivedAt: receipt.data.received_at, modifiedAt: receipt.data.source_modified_at, rows: review?.rows ?? 0, matched: review?.matched ?? 0, unmatched: review?.unmatched ?? 0, absent: review?.absent ?? 0, urlCount: review?.urlCount ?? 0 } : null,
      jobs: ((jobs.data ?? []) as any[]).map((j: any): CanaryJob => ({ id: j.id, phase: j.phase, state: j.state, created_at: j.created_at, reviewed_at: j.reviewed_at, items: withThumbs.filter(i => i.jobId === j.id) })),
    };
  });

export const registerPhotoBridgeKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    // Web SSH terminals often add line breaks, spaces or invisible characters when copying; strip them, and accept a pasted
    // line that still includes surrounding text as long as exactly one 44-character key is present.
    const raw = String((d as { publicKey?: unknown } | null)?.publicKey ?? "").slice(0, 2000);
    const compact = raw.replace(/[\s\u200B-\u200D\uFEFF\u00A0]/g, "");
    const found = /^[A-Za-z0-9+/]{43}=$/.test(compact) ? [compact] : (compact.match(/[A-Za-z0-9+/]{43}=/g) ?? []);
    if (found.length !== 1) throw new Error("Paste only the 44-character public key line (it ends with =).");
    return { publicKey: found[0] };
  })
  .handler(async ({ context, data }) => {
    const ctx = context as unknown as Ctx;
    await requireHiLineOwner(ctx);
    const { data: result, error } = await ctx.supabase.rpc("register_photo_bridge_key", { p_dealership: HILINE_PHOTO_DEALERSHIP, p_public_key: data.publicKey, p_label: "Cloudways bridge" });
    if (error) {
      const m = error.message ?? "";
      throw new Error(m.includes("Invalid public key") ? "That is not a valid bridge public key; paste the 44-character line printed by keygen."
        : m.includes("reused") ? "This key was revoked earlier and cannot be reused; run keygen again after deleting private/bridge.key."
        : m.includes("Owner required") ? "Only a HiLine owner can register the bridge key." : "Bridge key was not accepted; please retry.");
    }
    return result as { keyId: string; state: string };
  });

export const revokePhotoBridgeKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as unknown as Ctx;
    await requireHiLineOwner(ctx);
    const { error } = await ctx.supabase.rpc("revoke_photo_bridge_key", { p_dealership: HILINE_PHOTO_DEALERSHIP });
    if (error) throw new Error("Revoke failed");
    return { state: "revoked" };
  });

export const recordPhotoRights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as unknown as Ctx;
    await requireHiLineOwner(ctx);
    const { data, error } = await ctx.supabase.rpc("photo_transfer_authorize", { p_dealership: HILINE_PHOTO_DEALERSHIP, p_rights: DEALERSYNC_RIGHTS_REFERENCE });
    if (error) throw new Error("Rights record failed");
    return data as { authorizationId: string; state: string };
  });

/** Creates the three-cover canary from the newest held, VIN+stock-proven Cloudways receipt. */
export const approvePhotoCanary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirmation: z.literal("APPROVE 3 COVER TEST") }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as unknown as Ctx;
    await requireHiLineOwner(ctx);
    if (!PHOTO_CANARY_INTAKE_ENABLED) throw new Error("Canary locked");
    const auth = await ctx.supabase.from("photo_transfer_authorizations").select("id").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).eq("verified_by", ctx.userId).eq("active", true).gt("expires_at", new Date().toISOString()).order("verified_at", { ascending: false }).limit(1).maybeSingle();
    if (!auth.data) throw new Error("Record DealerSync rights first");
    const receipt = await ctx.supabase.from("feed_delivery_receipts").select("content_sha256,review").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).eq("status", "held").order("received_at", { ascending: false }).limit(1).maybeSingle();
    if (!receipt.data) throw new Error("No verified Cloudways CSV receipt yet");
    const items = selectCanaryItems((receipt.data.review as { photoItems?: [] })?.photoItems ?? []);
    return adminRpc("photo_transfer_create", { p_owner: ctx.userId, p_manifest: { dealershipId: HILINE_PHOTO_DEALERSHIP, providerDealerId: "HiLineMotors", host: "images.dealersync.com", phase: "canary", csvHash: receipt.data.content_sha256, authorizationId: auth.data.id, confirmation: data.confirmation, items } }) as Promise<{ jobId: string; state: string }>;
  });

export const controlPhotoJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.discriminatedUnion("action", [
    z.object({ action: z.literal("pause"), jobId: z.string().uuid() }),
    z.object({ action: z.literal("review"), jobId: z.string().uuid(), confirmation: z.literal("APPROVE PRIVATE PHOTOS FOR DISPLAY") }),
  ]).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as unknown as Ctx;
    await requireHiLineOwner(ctx);
    return adminRpc(`photo_transfer_${data.action}`, { p_owner: ctx.userId, p_job: data.jobId });
  });
