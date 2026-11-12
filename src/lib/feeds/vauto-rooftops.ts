import { z } from "zod";

export const VAUTO_GROUP_ROOFTOPS = ["Rockwall", "Sherman", "Volkswagen of Richardson"] as const;
export const vautoRooftopSetupSchema = z.object({
  dealershipId: z.string().uuid(),
  organization: z.string().trim().min(2).max(160),
  storeLabel: z.enum(VAUTO_GROUP_ROOFTOPS),
  providerRooftopId: z.string().trim().max(120).default(""),
  format: z.enum(["pending", "csv", "xml"]).default("pending"),
  transport: z.enum(["webhook_push", "https_pull"]).default("webhook_push"),
  scheduleMinutes: z.union([z.literal(360), z.literal(720), z.literal(1440)]).default(1440),
});
export type VAutoRooftopSetup = z.infer<typeof vautoRooftopSetupSchema>;

/** A dealer-group label never grants access or joins inventory. Store IDs must remain distinct. */
export function assertDistinctRooftopDealers(rows: readonly { dealershipId: string }[]) {
  const ids = rows.map(r => r.dealershipId).filter(Boolean);
  if (new Set(ids).size !== ids.length) throw new Error("Each rooftop must use a different existing dealership record");
}

export function rooftopAuthorizationState(setup: VAutoRooftopSetup) {
  return {
    dealershipId: setup.dealershipId,
    authorization: "pending" as const,
    source: "not_created" as const,
    sample: setup.format === "pending" ? "format_and_sample_required" as const : "authorized_sample_required" as const,
    mapping: "not_reviewed" as const,
    inventoryImport: "blocked" as const,
  };
}
