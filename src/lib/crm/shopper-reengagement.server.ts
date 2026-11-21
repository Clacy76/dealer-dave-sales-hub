import { acceptedContactMapping, reengagementNotification, type AcceptedHandoff, type VerifiedContactMapping, type ShopperEngagement, type CanonicalContact } from './shopper-reengagement';

/** Preparation only: deliberately no RPC, trigger, handler or production adapter until isolated approval.
 * Implementation must lock canonical contact + session/episode, revalidate roles/identity under caller
 * scope, and commit mapping/engagement claim + existing alert_send in ONE transaction. A JS Map or
 * browser store cannot implement this contract. No arbitrary notification recipient enters an endpoint. */
export type AtomicReengagementStore = {
  transaction<T>(operation: (tx: {
    acceptedHandoff(): Promise<{ handoff: AcceptedHandoff; mapping: VerifiedContactMapping | null }>;
    saveMapping(mapping: VerifiedContactMapping): Promise<void>;
    engagedSession(): Promise<{ event: ShopperEngagement; mapping: VerifiedContactMapping | null; contact: CanonicalContact | null }>;
    claimEngagement(key: string): Promise<boolean>;
    alertAssigned(plan: Extract<ReturnType<typeof reengagementNotification>, { notify: true }>): Promise<void>;
  }) => Promise<T>): Promise<T>;
};
export function prepareAcceptedHandoffMapping(store: AtomicReengagementStore) {
  return store.transaction(async tx => {
    const { handoff, mapping } = await tx.acceptedHandoff();
    const canonical = acceptedContactMapping(handoff, mapping);
    if (!mapping) await tx.saveMapping(canonical);
    return canonical;
  });
}
export function prepareShopperReengagement(store: AtomicReengagementStore) {
  return store.transaction(async tx => {
    const { event, mapping, contact } = await tx.engagedSession();
    const plan = reengagementNotification(event, mapping, contact);
    if (!plan.notify) return { notified: false as const, reason: plan.reason };
    // Global session/episode claim independent of recipient: reassignment cannot notify twice.
    if (!await tx.claimEngagement(plan.key)) return { notified: false as const, reason: 'already_notified' };
    await tx.alertAssigned(plan);
    return { notified: true as const, recipient: plan.userId, link: plan.link };
  });
}