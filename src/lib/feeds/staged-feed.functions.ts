import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { LIVE_FEED_INGESTION_ENABLED, requireReleaseGate } from "@/lib/release-gates";
import { checkedHeaderMapping, headerFingerprint, stagedReviewSchema } from "./staged";
import { resolvePhotoColumn } from "./snapshot";

type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database>; userId: string; claims: Record<string, unknown> };

async function requireOwner(ctx: Ctx, sourceId: string, dealershipId?: string) {
  const { data: source, error } = await ctx.supabase.from("feed_sources").select("*").eq("id", sourceId).maybeSingle();
  if (error || !source || (dealershipId && source.dealership_id !== dealershipId)) throw new Error("Feed source not found");
  const { data: owner } = await ctx.supabase.rpc("has_dealership_role", { _user_id: ctx.userId, _dealership_id: source.dealership_id, _roles: ["owner"] });
  if (!owner) throw new Error("Only the dealership owner can manage staged feed approval");
  return source;
}

const safeReceipt = z.object({
  id: z.string().uuid(), delivery_id: z.string(), content_sha256: z.string(), status: z.string(),
  bytes: z.number(), source_modified_at: z.string(), received_at: z.string(), attempts: z.number(),
  import_id: z.string().uuid().nullable(), last_error: z.string().nullable(),
});
const activationSummary = z.object({ active: z.boolean(), reviewed_at: z.string() });
export type StagedFeedStatus = {
  releaseLocked: boolean; stagingSchemaReady: boolean;
  source: { id: string; name: string; status: string; hasWebhookSecret: boolean };
  activation: z.infer<typeof activationSummary> | null;
  receipts: z.infer<typeof safeReceipt>[];
};

export const getStagedFeedStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: z.string().uuid(), dealershipId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<StagedFeedStatus> => {
    const source = await requireOwner(context, data.sourceId, data.dealershipId);
    const db = context.supabase as unknown as {
      from: (table: string) => {
        select: (columns: string) => {
          eq: (column: string, value: string) => {
            maybeSingle: () => Promise<{ data: unknown; error: { message: string } | null }>;
            order: (column: string, options: { ascending: boolean }) => { limit: (count: number) => Promise<{ data: unknown; error: { message: string } | null }> };
          };
        };
      };
    };
    const activationResult = await db.from("feed_source_activation").select("source_id,provider,provider_dealer_id,file_name,format,headers,header_sha256,mapping,image_column,min_rows,max_missing_percent,full_snapshot_confirmed,consent_confirmed,photos_authorized,active,reviewed_by,reviewed_at").eq("source_id", source.id).maybeSingle();
    if (activationResult.error) return { releaseLocked: !LIVE_FEED_INGESTION_ENABLED, stagingSchemaReady: false, source: { id: source.id, name: source.name, status: source.status, hasWebhookSecret: source.has_webhook_secret }, activation: null, receipts: [] };
    const receiptResult = await db.from("feed_delivery_receipts").select("id,delivery_id,content_sha256,status,bytes,source_modified_at,received_at,attempts,import_id,last_error").eq("source_id", source.id).order("received_at", { ascending: false }).limit(10);
    // Mapping-only provisioning intentionally does not create delivery tables.
    if (receiptResult.error && !["42P01", "PGRST205"].includes((receiptResult.error as { code?: string }).code ?? "")) throw new Error("Receipt status is unavailable");
    return {
      releaseLocked: !LIVE_FEED_INGESTION_ENABLED, stagingSchemaReady: !receiptResult.error,
      source: { id: source.id, name: source.name, status: source.status, hasWebhookSecret: source.has_webhook_secret },
      activation: activationResult.data ? activationSummary.parse(activationResult.data) : null,
      receipts: z.array(safeReceipt).parse(receiptResult.data ?? []),
    };
  });

export const saveStagedFeedReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => stagedReviewSchema.parse(d))
  .handler(async ({ data, context }) => {
    const source = await requireOwner(context, data.sourceId, data.dealershipId);
    if (source.transport !== "webhook_push" || (source.format !== "csv" && source.format !== "xml") || source.format !== data.format || source.import_mode !== "snapshot") throw new Error("Use a matching signed CSV or XML push source in full-snapshot mode");
    checkedHeaderMapping(data.headers, data.mapping);
    const imageColumn = resolvePhotoColumn(data.headers, data.provider, data.imageColumn);
    if (imageColumn && !data.headers.includes(imageColumn)) throw new Error("Selected photo column is missing");
    const headerSha256 = await headerFingerprint(data.headers);
    const { error } = await context.supabase.rpc("save_feed_source_activation" as never, {
      _source_id: data.sourceId, _provider: data.provider, _provider_dealer_id: data.providerDealerId,
      _file_name: data.fileName, _format: data.format, _headers: data.headers, _header_sha256: headerSha256,
      _mapping: data.mapping, _image_column: imageColumn, _min_rows: data.minRows,
      _max_missing_percent: data.maxMissingPercent, _full_snapshot_confirmed: data.fullSnapshotConfirmed,
      _consent_confirmed: data.consent, _photos_authorized: data.photosAuthorized,
    } as never);
    if (error) throw new Error(`Mapping review was not saved: ${error.message}`.slice(0, 500));
    return { saved: true, active: false, headerSha256 };
  });

export const setStagedFeedActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: z.string().uuid(), dealershipId: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    requireReleaseGate(LIVE_FEED_INGESTION_ENABLED, "Staged feed activation");
    if (context.claims["aal"] !== "aal2") throw new Error("Two-step verification is required for feed activation");
    const source = await requireOwner(context, data.sourceId, data.dealershipId);
    if (data.active && (source.status !== "active" || !source.approved_by)) throw new Error("Approve the feed source before activation");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("set_feed_source_activation_active" as never, { _source_id: source.id, _active: data.active, _actor_id: context.userId } as never);
    if (error) throw new Error("Feed activation state was not changed");
    return { active: data.active };
  });
