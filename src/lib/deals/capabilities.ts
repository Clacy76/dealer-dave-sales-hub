/** Isolated policy specification only; not a replacement for database authorization. */
export type DealRole = 'owner' | 'general_manager' | 'general_sales_manager' | 'sales_manager' | 'finance_manager' | 'consultant';
export type DealAction = 'settings' | 'structure' | 'approve' | 'price_override' | 'finance' | 'submit_own' | 'read_own_status';
export interface DealAuthority {
  roles: readonly string[];
  membershipDealerId: string;
  dealDealerId: string;
  ownDeal: boolean;
  requestedDiscount: number;
  salesManagerDiscountLimit: number | null;
  financeOverride: { dealerId: string; maxDiscount: number; expiresAt: number; revoked: boolean } | null;
  now: number;
}
export function permitsDealAction(authority: DealAuthority, action: DealAction): boolean {
  const a = authority;
  if (a.membershipDealerId !== a.dealDealerId || !a.roles.length) return false;
  const has = (role: DealRole) => a.roles.includes(role);
  const leadership = has('owner') || has('general_manager') || has('general_sales_manager');
  // Finance Manager carries the same deal-desk authority as Sales Manager.
  const manager = leadership || has('sales_manager') || has('finance_manager');
  if (action === 'settings') return has('owner');
  if (action === 'submit_own' || action === 'read_own_status') return a.ownDeal && a.roles.some(r => ['owner', 'general_manager', 'general_sales_manager', 'sales_manager', 'finance_manager', 'consultant'].includes(r));
  if (action === 'finance') return leadership || has('finance_manager');
  if (action === 'structure') return manager;
  if (!Number.isFinite(a.requestedDiscount) || a.requestedDiscount < 0) return false;
  if (leadership) return true;
  if (manager && a.salesManagerDiscountLimit !== null && Number.isFinite(a.salesManagerDiscountLimit) && a.salesManagerDiscountLimit >= 0 && a.requestedDiscount <= a.salesManagerDiscountLimit) return true;
  const d = a.financeOverride;
  return action === 'price_override' && has('finance_manager') && d !== null && !d.revoked && d.dealerId === a.dealDealerId && Number.isFinite(d.expiresAt) && d.expiresAt > a.now && Number.isFinite(d.maxDiscount) && d.maxDiscount >= 0 && a.requestedDiscount <= d.maxDiscount;
}