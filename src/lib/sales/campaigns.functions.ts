import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";


/**
 * Live campaign send. Fails closed: no email provider is connected, so this never opens a network connection,
 * never queues work and never changes a campaign. It only records that a live send was asked for and refused.
 */
export const requestLiveCampaignSend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: role, error } = await context.supabase.rpc("diq_sales_role", { _uid: context.userId });
    if (error || (role !== "rep" && role !== "manager")) return { ok: false as const, sent: 0, error: "DealerIQ Sales access is required.", blockers: [] as string[] };
    const { organizationCampaignProvider } = await import("./campaign-provider.server");
    const { blockers } = organizationCampaignProvider().refuseLiveSend();
    const log = await context.supabase.rpc("diq_sales_campaign_log_live_block", { _campaign: data.campaignId, _reasons: blockers });
    if (log.error) return { ok: false as const, sent: 0, error: "Campaign not found or not yours.", blockers: [] as string[] };
    return { ok: false as const, sent: 0, error: "Live sending is not available. Nothing was sent.", blockers };
  });
