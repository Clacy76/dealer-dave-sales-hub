import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sha256 } from "./csv";
import { prepareDealerSyncImport, sameDealerSyncDiff } from "./dealersync-import";

const diffSchema = z.object({
  adds: z.number().int().nonnegative(), priceChanges: z.number().int().nonnegative(),
  statusChanges: z.number().int().nonnegative(), same: z.number().int().nonnegative(),
  conflicts: z.number().int().nonnegative(), notInFeed: z.number().int().nonnegative(),
});
const inputSchema = z.object({
  dealershipId: z.string().uuid(), fileName: z.string().min(1).max(255),
  fileText: z.string().min(1).max(10 * 1024 * 1024),
  mapping: z.record(z.string(), z.number().int().nonnegative()),
  expectedDiff: diffSchema, approved: z.literal(true),
});

/** One-time owner action, separate from locked automatic feeds. The existing RPC remains the atomic writer. */
export const importOwnerDealerSyncCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: owner, error: ownerError } = await context.supabase.rpc("has_dealership_role", {
      _user_id: context.userId, _dealership_id: data.dealershipId, _roles: ["owner"],
    });
    if (ownerError || !owner) throw new Error("Only the HiLine dealership owner can approve this import.");

    const { data: dealership, error: dealershipError } = await context.supabase
      .from("dealerships").select("name").eq("id", data.dealershipId).maybeSingle();
    if (dealershipError || !dealership || dealership.name.toLowerCase().replace(/\s/g, "") !== "hilinemotors") {
      throw new Error("This approval path is only for the authorized HiLine DealerSync file.");
    }
    const { data: existing, error: inventoryError } = await context.supabase
      .from("vehicles").select("vin,stock_number,price,status").eq("dealership_id", data.dealershipId).limit(5000);
    if (inventoryError) throw new Error("Saved inventory could not be rechecked. Nothing was imported.");

    const prepared = prepareDealerSyncImport(data, existing ?? []);
    if (!sameDealerSyncDiff(prepared.diff, data.expectedDiff)) {
      throw new Error("Inventory changed after your review. Reload this page and approve the updated comparison again.");
    }
    const { data: importId, error } = await context.supabase.rpc("commit_inventory_import", {
      _dealership_id: data.dealershipId, _location_id: null as unknown as string, _file_name: data.fileName,
      _file_sha256: await sha256(data.fileText), _mode: prepared.mode, _mapping: prepared.mappingByHeader,
      _rows: prepared.rows, _errors: prepared.errors, _total_rows: prepared.totalRows,
    });
    if (error || !importId) throw new Error(`Import failed; the database reported no successful approval: ${error?.message ?? "unknown error"}`.slice(0, 500));
    return { importId, mode: prepared.mode, diff: prepared.diff };
  });
