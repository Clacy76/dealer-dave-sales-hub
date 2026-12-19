import { LIVE_CAMPAIGN_SENDING_ENABLED, providerStatus, type ProviderStatus } from "./campaigns";

/** Narrow, organization-owned email boundary. A future adapter must be explicitly activated, not auto-detected from secrets. */
export type OrganizationCampaignMessage = {
  campaignId: string;
  approvedContentVersion: number;
  approvedAudienceVersion: number;
  idempotencyKey: string;
  from: { name: string; email: string };
  replyTo: string;
  to: string;
  subject: string;
  text: string;
};
export type OrganizationSendResult = { ok: false; sent: 0; blockers: string[] };
export interface OrganizationCampaignProvider {
  status(): ProviderStatus;
  /** No adapter in this draft can return delivered or queued. */
  send(message: OrganizationCampaignMessage): Promise<OrganizationSendResult>;
  refuseLiveSend(): OrganizationSendResult;
}

/** Deliberately has no fetch, SDK, worker or secret read. Simulation dispatch stays in the checked database RPC. */
export function organizationCampaignProvider(): OrganizationCampaignProvider {
  const refuseLiveSend = (): OrganizationSendResult => ({
    ok: false, sent: 0, blockers: [
      ...(!LIVE_CAMPAIGN_SENDING_ENABLED ? ["Live sending is switched off for this app."] : []), ...providerStatus().blockers,
    ],
  });
  return { status: providerStatus, refuseLiveSend, async send(_message) { return refuseLiveSend(); } };
}
