import { z } from "zod";
import { MAX_PUSH_BYTES } from "./push-body";

/** Evidence only. Neither a stable stat nor a provider send notice proves completion. */
export const cloudwaysEvidenceSchema = z.object({
  fileName: z.literal("dealersync-dealeriq.csv"),
  providerDealerId: z.literal("HiLineMotors"),
  bytes: z.number().int().min(1).max(MAX_PUSH_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  before: z.object({ size: z.number().int().positive(), modifiedNs: z.string().regex(/^\d+$/), identity: z.string().min(1) }),
  after: z.object({ size: z.number().int().positive(), modifiedNs: z.string().regex(/^\d+$/), identity: z.string().min(1) }),
  regularFile: z.boolean(), symlink: z.boolean(),
  completedDeliveryVerified: z.boolean(),
});
export function cloudwaysShadowReadiness(input: unknown) {
  const e = cloudwaysEvidenceSchema.parse(input);
  const blockers: string[] = [];
  if (!e.regularFile || e.symlink) blockers.push("A regular non-symlink file is required");
  if (e.before.size !== e.after.size || e.before.modifiedNs !== e.after.modifiedNs || e.before.identity !== e.after.identity || e.bytes !== e.after.size) blockers.push("File changed or bytes are incomplete");
  if (!e.completedDeliveryVerified) blockers.push("Completed DealerSync delivery must be verified separately");
  return { stableRead: blockers.filter(b => b !== "Completed DealerSync delivery must be verified separately").length === 0,
    shadowCandidate: blockers.length === 0, blockers, inventoryWritten: false as const, liveImportAuthorized: false as const };
}