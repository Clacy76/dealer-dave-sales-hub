import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { driveSetupSchema, DRIVE_VERSION, reviewDriveSnapshot } from "./drive";
import { sha256 } from "@/lib/inventory/csv";

type Context = { userId: string; supabase: import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database> };
async function authorize(context: Context, dealershipId: string, ownerOnly = false) {
  const { data, error } = await context.supabase.rpc("has_dealership_role", { _user_id: context.userId, _dealership_id: dealershipId, _roles: ownerOnly ? ["owner"] : ["owner", "sales_manager", "inventory_staff"] });
  if (error || !data) throw new Error("Authorized dealership inventory access required.");
}
export const driveStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ dealershipId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await authorize(context, data.dealershipId);
    const { data: events, error } = await context.supabase.from("audit_events").select("id,action,details,created_at").eq("dealership_id", data.dealershipId).eq("actor_id", context.userId).in("action", ["drive.setup_prepared", "drive.snapshot_reviewed", "drive.review_failed"]).order("created_at", { ascending: false }).limit(30);
    if (error) throw new Error("Drive review history could not be loaded.");
    const { driveConnectionReady } = await import("./drive.server");
    return { events: events ?? [], connected: driveConnectionReady(), automaticSync: false, archiveEnabled: false, version: DRIVE_VERSION };
  });
export const saveDriveSetup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(d => driveSetupSchema.parse(d))
  .handler(async ({ data, context }) => {
    await authorize(context, data.dealershipId, true);
    const { error } = await context.supabase.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: context.userId, action: "drive.setup_prepared", entity: "dealership", entity_id: data.dealershipId, details: { version: DRIVE_VERSION, setup: data, status: "prepared_only", authorization: "owner_acknowledgement_not_executed_signature", inventoryWritten: false } });
    if (error) throw new Error("Drive setup could not be saved.");
    return { saved: true, activated: false };
  });
export const reviewDriveFeed = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ setup: driveSetupSchema, sample: z.string().max(2_000_000).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await authorize(context, data.setup.dealershipId);
    try {
      let text: string; let modifiedTime = new Date().toISOString(); let fileId: string | null = null;
      const fromSample = data.sample !== undefined;
      if (fromSample) text = data.sample ?? "";
      else { const { readDriveCsv } = await import("./drive.server"); const input = await readDriveCsv(data.setup); text = input.text; if (!input.modifiedTime) throw new Error("Drive modification time is missing."); modifiedTime = input.modifiedTime; fileId = input.fileId; }
      const { data: existing, error } = await context.supabase.from("vehicles").select("vin,stock_number,price,status").eq("dealership_id", data.setup.dealershipId).eq("source", "csv").neq("status", "sold").limit(5001);
      if (error || !existing || existing.length > 5000) throw new Error("Complete dealer inventory could not be read safely.");
      const result = reviewDriveSnapshot(text, data.setup, existing, modifiedTime);
      const hash = await sha256(text);
      // Evidence only; audit rows are NEVER trusted as activation permissions or job configuration.
      const { error: logError } = await context.supabase.from("audit_events").insert({ dealership_id: data.setup.dealershipId, actor_id: context.userId, action: "drive.snapshot_reviewed", entity: "dealership", entity_id: data.setup.dealershipId, details: { version: DRIVE_VERSION, fromSample, fileId, modifiedTime: fromSample ? null : modifiedTime, sha256: hash, rows: result.totalRows, valid: result.validRows, blockers: result.blockers, diff: result.diff, photoUrls: result.photoUrls, inventoryWritten: false } });
      if (logError) throw new Error("Review evidence could not be saved. Nothing was imported.");
      return { ...result, fromSample, fileId, modifiedTime: fromSample ? null : modifiedTime, sha256: hash };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Drive review failed";
      await context.supabase.from("audit_events").insert({ dealership_id: data.setup.dealershipId, actor_id: context.userId, action: "drive.review_failed", entity: "dealership", entity_id: data.setup.dealershipId, details: { version: DRIVE_VERSION, error: message.slice(0, 1000), inventoryWritten: false } });
      throw e;
    }
  });