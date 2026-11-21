import { shopperSessionLink } from './session-navigation';

export const SHOPPER_REENGAGEMENT_READY = false;
export type VerifiedContactMapping = { dealerId: string; shopperUserId: string; customerId: string };
/** All fields are resolved/verified inside the future atomic backend operation, never browser input. */
export type AcceptedHandoff = {
  dealerId: string; shopperUserId: string; verifiedIdentity: boolean; sessionDealerId: string;
  customerId: string; customerDealerId: string; conversationId: string; conversationDealerId: string;
  status: 'requested' | 'claimed' | 'acknowledged'; contactConsent: boolean;
  canonicalAssignee: string | null; conversationAssignee: string | null; assigneeActive: boolean;
};
export function acceptedContactMapping(handoff: AcceptedHandoff, existing: VerifiedContactMapping | null): VerifiedContactMapping {
  if (!handoff.verifiedIdentity || !handoff.shopperUserId || !handoff.contactConsent) throw new Error('Verified consented handoff required');
  if (handoff.status !== 'claimed' && handoff.status !== 'acknowledged') throw new Error('Accepted handoff required');
  if (!handoff.dealerId || handoff.sessionDealerId !== handoff.dealerId || handoff.customerDealerId !== handoff.dealerId || handoff.conversationDealerId !== handoff.dealerId) throw new Error('Same dealership required');
  if (!handoff.customerId || !handoff.conversationId || !handoff.canonicalAssignee || handoff.canonicalAssignee !== handoff.conversationAssignee || !handoff.assigneeActive) throw new Error('Canonical assignment must be reconciled');
  if (existing && (existing.dealerId !== handoff.dealerId || existing.shopperUserId !== handoff.shopperUserId || existing.customerId !== handoff.customerId)) throw new Error('Existing shopper contact mapping conflicts');
  return existing ?? { dealerId: handoff.dealerId, shopperUserId: handoff.shopperUserId, customerId: handoff.customerId };
}
export type ShopperEngagement = {
  dealerId: string; shopperUserId: string; verifiedIdentity: boolean; sessionId: string;
  kind: 'vehicle' | 'website' | 'consumer'; source: 'vehicle_qr' | 'showroom_qr' | 'dealer_website' | 'consumer_app';
  /** Immutable backend-issued session/resume episode; never regenerated per message or supplied by the browser. */
  episodeId: string; trigger: 'shopper_turn' | 'page_open' | 'assistant_turn'; turnPersisted: boolean;
  sessionCustomerId: string | null; reviewDisclosureAccepted: boolean;
};
export type CanonicalContact = { dealerId: string; customerId: string; assignedTo: string | null; assigneeActive: boolean; consentPreserved: boolean; conversationId: string; conversationDealerId: string };
export function reengagementNotification(event: ShopperEngagement, mapping: VerifiedContactMapping | null, contact: CanonicalContact | null) {
  if (event.trigger !== 'shopper_turn' || !event.turnPersisted) return { notify: false as const, reason: 'not_engagement' };
  if (!event.verifiedIdentity || !event.shopperUserId || !event.reviewDisclosureAccepted) return { notify: false as const, reason: 'unverified_or_undisclosed' };
  if (!mapping || !contact || mapping.shopperUserId !== event.shopperUserId || mapping.dealerId !== event.dealerId || contact.dealerId !== event.dealerId || contact.conversationDealerId !== event.dealerId || contact.customerId !== mapping.customerId || event.sessionCustomerId !== mapping.customerId) return { notify: false as const, reason: 'no_same_dealer_mapping' };
  if (!contact.consentPreserved) return { notify: false as const, reason: 'consent_unavailable' };
  if (!contact.assignedTo || !contact.assigneeActive) return { notify: false as const, reason: 'no_current_active_assignee' };
  if (!event.episodeId || !event.sessionId || !contact.conversationId) throw new Error('Durable engagement identity required');
  // Personal consumer chat has no persisted dealer-bound transcript contract yet.
  if (event.kind === 'consumer') return { notify: false as const, reason: 'consumer_not_connected' };
  const expectedSource = event.kind === 'vehicle' ? event.source === 'vehicle_qr' : event.source === 'showroom_qr' || event.source === 'dealer_website';
  if (!expectedSource) throw new Error('Entry source does not match session');
  const key = `shopper-engaged:${event.dealerId}:${event.kind}:${event.sessionId}:${event.episodeId}`;
  return { notify: true as const, key, dealershipId: event.dealerId, userId: contact.assignedTo,
    kind: 'customer_message' as const, priority: 'normal' as const, title: 'Shopper resumed D.A.I.V.E.',
    body: 'An assigned shopper is chatting. Open the saved conversation.',
    link: shopperSessionLink(event.dealerId, event.kind, event.sessionId), entity: 'conversation' as const, entityId: contact.conversationId };
}