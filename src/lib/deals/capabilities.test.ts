import { describe, expect, it } from 'vitest';
import { permitsDealAction, type DealAuthority } from './capabilities';
const authority = (role: string): DealAuthority => ({ roles: [role], membershipDealerId: 'dealer-a', dealDealerId: 'dealer-a', ownDeal: true, requestedDiscount: 100, salesManagerDiscountLimit: null, financeOverride: null, now: 1000 });
describe('isolated owner-approved Deal Desk policy specification', () => {
  it('reserves settings to Owner', () => {
    expect(permitsDealAction(authority('owner'), 'settings')).toBe(true);
    for (const role of ['general_manager', 'general_sales_manager', 'sales_manager', 'finance_manager', 'consultant']) expect(permitsDealAction(authority(role), 'settings')).toBe(false);
  });
  it('gives GM and GSM sales management and approvals', () => {
    for (const role of ['general_manager', 'general_sales_manager']) for (const action of ['structure', 'approve', 'price_override'] as const) expect(permitsDealAction(authority(role), action)).toBe(true);
  });
  it('limits Sales Manager approvals to configured authority', () => {
    const a = authority('sales_manager');
    expect(permitsDealAction(a, 'structure')).toBe(true);
    expect(permitsDealAction(a, 'approve')).toBe(false);
    expect(permitsDealAction({ ...a, salesManagerDiscountLimit: 100 }, 'approve')).toBe(true);
    expect(permitsDealAction({ ...a, salesManagerDiscountLimit: 99 }, 'approve')).toBe(false);
  });
  it('gives Finance Manager finance but not undelegated discounts or sales approval', () => {
    const a = authority('finance_manager');
    expect(permitsDealAction(a, 'finance')).toBe(true);
    expect(permitsDealAction(a, 'approve')).toBe(false);
    expect(permitsDealAction(a, 'price_override')).toBe(false);
    const delegation = { dealerId: 'dealer-a', maxDiscount: 100, expiresAt: 1001, revoked: false };
    expect(permitsDealAction({ ...a, financeOverride: delegation }, 'price_override')).toBe(true);
    for (const patch of [{ revoked: true }, { expiresAt: 1000 }, { dealerId: 'dealer-b' }, { maxDiscount: 99 }]) expect(permitsDealAction({ ...a, financeOverride: { ...delegation, ...patch } }, 'price_override')).toBe(false);
  });
  it('allows consultant own submission/status only', () => {
    const a = authority('consultant');
    for (const action of ['submit_own', 'read_own_status'] as const) {
      expect(permitsDealAction(a, action)).toBe(true);
      expect(permitsDealAction({ ...a, ownDeal: false }, action)).toBe(false);
    }
    for (const action of ['approve', 'price_override', 'finance', 'structure'] as const) expect(permitsDealAction(a, action)).toBe(false);
  });
  it('rejects cross-dealership and unknown roles', () => {
    expect(permitsDealAction({ ...authority('owner'), dealDealerId: 'dealer-b' }, 'approve')).toBe(false);
    expect(permitsDealAction(authority('platform_admin'), 'settings')).toBe(false);
  });
});