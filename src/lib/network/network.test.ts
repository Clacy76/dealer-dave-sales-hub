import { describe, expect, it, vi } from 'vitest';
import { MARKETPLACE_NETWORK_READY, NETWORK_EMPLOYER_ENROLLMENT_READY } from '@/lib/release-gates';
import { monthlyPayment } from '@/lib/deals/math';
import { managementNav } from '@/lib/workspace-nav';
import { NETWORK_EMAIL_ENABLED, NETWORK_RETURN_ORIGINS, answerSchema, bridgeParams, capView, compareOffers, dealerSettingsSchema, enrollSchema, isPersonalEmail, networkError, offerMath, parseEmployees, prefsSchema, readAdmin, readRequests, requestEstimate, shareLink, totalText, type Offer } from './network';
import { EMPLOYER_RELEASE_FUNCTIONS, networkRpc } from './network.server';

const offer = (o: Partial<Offer>): Offer => ({ id: 'o1', kind: 'offer', title: '2025 Synthetic Sedan', stock: 'SYN-1', price: 24000, fees: 600, tax: 1500, protection: null, protection_price: 0, otd: 26100, down: 2000, trade_allowance: null, funding: 'dealer', term: 60, apr: 6.9, conditions: '', expires_on: '2099-01-01', expired: false, ...o });
const prefs = { financing: 'credit_union', timing: 'this_month', term: 60, down: 2000, budgetPayment: 450, trade: null, altOk: false };

describe('marketplace network release gate', () => {
  it('is off, sends no email, trusts no return address and stays out of the dealership menu', () => {
    expect(MARKETPLACE_NETWORK_READY).toBe(false); expect(NETWORK_EMAIL_ENABLED).toBe(false); expect(NETWORK_RETURN_ORIGINS).toEqual([]);
    expect(managementNav('d1', ['owner'], true).some(n => n.label === 'Marketplace')).toBe(false);
  });
  it('employer enrollment is released on its own; every offer, request, dealer and listing function stays locked before any database call', async () => {
    expect(NETWORK_EMPLOYER_ENROLLMENT_READY).toBe(true);
    expect([...EMPLOYER_RELEASE_FUNCTIONS].sort()).toEqual(['network_attribute', 'network_code_info', 'network_org_enroll', 'network_org_mine', 'network_org_queue', 'network_org_review']);
    const rpc = vi.fn().mockResolvedValue({ data: 'ok', error: null });
    for (const name of ['network_request_send', 'network_my_requests', 'network_respond', 'network_select', 'network_withdraw', 'network_inbox', 'network_dealer_get', 'network_dealer_save', 'network_alt_dealers', 'network_vehicle_ref'])
      await expect(networkRpc({ rpc }, name, {}, 'x')).rejects.toThrow(/paused/);
    expect(rpc).not.toHaveBeenCalled();
    await expect(networkRpc({ rpc }, 'network_org_mine', {}, 'x')).resolves.toBe('ok');
    expect(rpc).toHaveBeenCalledTimes(1);
    await expect(networkRpc({ rpc }, 'network_org_mine', {}, 'x', { network: false, employer: false })).rejects.toThrow(/paused/);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('reads the administrator numbers, and an unexpected shape as zeros rather than a guess', () => {
    expect(readAdmin({ totals: { pending: 3, approved: 2, reach: 190, attributed: 6 }, orgs: [] }).totals).toEqual({ pending: 3, approved: 2, reach: 190, attributed: 6 });
    expect(readAdmin([{ id: 'x' }])).toEqual({ totals: { pending: 0, approved: 0, reach: 0, attributed: 0 }, orgs: [] });
  });
});

describe('bridge from the marketplace', () => {
  const code = 'a'.repeat(20);
  it('reads only opaque public references', () => {
    expect(bridgeParams({ ref: code, v: 'abcdefgh12', listing: 'mkt-listing-0001', user: 'u1', token: 'secret', email: 'a@b.test' })).toEqual({ ref: code, v: 'abcdefgh12', listing: null, back: null });
    expect(bridgeParams({ ref: 'not-a-code', v: '../etc', listing: 'x' })).toEqual({ ref: null, v: null, listing: null, back: null });
    expect(bridgeParams({ listing: 'mkt-listing-0001' }).listing).toBe('mkt-listing-0001');
  });
  it('keeps a return address only for an exact allowlisted https origin', () => {
    const allowed = ['https://marketplace.example'];
    expect(bridgeParams({ back: 'https://marketplace.example/listing/1' }, allowed).back).toBe('https://marketplace.example/listing/1');
    for (const back of ['https://marketplace.example.evil.test/x', 'http://marketplace.example/x', 'javascript:alert(1)', 'https://user:pw@marketplace.example/x', '//marketplace.example']) expect(bridgeParams({ back }, allowed).back).toBeNull();
    expect(bridgeParams({ back: 'https://marketplace.example/listing/1' }).back).toBeNull();
    expect(shareLink('https://app.example/', code)).toBe(`https://app.example/network?ref=${code}`);
  });
});

describe('what may be sent', () => {
  it('a request has no room for contact or credit details', () => {
    expect(prefsSchema.safeParse(prefs).success).toBe(true);
    for (const extra of [{ email: 'a@b.test' }, { phone: '555-0100' }, { creditScore: 700 }, { ssn: '000-00-0000' }, { name: 'Synthetic Shopper' }]) expect(prefsSchema.safeParse({ ...prefs, ...extra }).success).toBe(false);
    expect(prefsSchema.safeParse({ ...prefs, trade: { year: 2018, make: 'Synthetic', model: 'Hatch', payoff: 4000, vin: 'X' } }).success).toBe(false);
    expect(prefsSchema.safeParse({ ...prefs, term: 84 }).success).toBe(false);
  });
  it('employers give an exact headcount of 10 or more; name and role are optional; a lender link must be https', () => {
    const base = { name: 'Synthetic Co', contactName: '', contactRole: '', applyUrl: '', attest: true };
    expect(enrollSchema.safeParse({ ...base, kind: 'employer', employees: 10 }).success).toBe(true);
    expect(enrollSchema.safeParse({ ...base, kind: 'employer', employees: 137, contactName: 'A Person', contactRole: 'HR' }).success).toBe(true);
    for (const employees of [null, 9, 0, -20, 12.5, 6_000_000]) expect(enrollSchema.safeParse({ ...base, kind: 'employer', employees }).success).toBe(false);
    expect(enrollSchema.safeParse({ ...base, kind: 'employer', employees: 50, attest: false }).success).toBe(false);
    expect(enrollSchema.safeParse({ ...base, kind: 'employer', employees: 50, name: 'X' }).success).toBe(false);
    expect(enrollSchema.safeParse({ ...base, kind: 'employer', employees: 50, ssn: '000-00-0000' }).success).toBe(false);
    expect(enrollSchema.safeParse({ ...base, kind: 'lender', employees: null, applyUrl: 'http://insecure.example' }).success).toBe(false);
    expect(enrollSchema.safeParse({ ...base, kind: 'lender', employees: null, applyUrl: 'https://apply.synthetic-cu.example/auto' }).success).toBe(true);
    expect(['48', ' 1200 ', '20+', '10-19', 'about 50', '', '12.5'].map(parseEmployees)).toEqual([48, 1200, null, null, null, null, null]);
    expect([isPersonalEmail('a@gmail.com'), isPersonalEmail('hr@synthetic-co.example'), isPersonalEmail(null)]).toEqual([true, false, false]);
  });
  it('a dealer joins only with display consent and states an APR and term for dealer financing', () => {
    const s = { participate: true, consent: false, acceptsRequests: true, outsideFinancing: 'unknown', methods: [], cuFriendly: false, altFinancing: false };
    expect(dealerSettingsSchema.safeParse(s).success).toBe(false);
    expect(dealerSettingsSchema.safeParse({ ...s, consent: true }).success).toBe(true);
    expect(dealerSettingsSchema.safeParse({ ...s, participate: false }).success).toBe(true);
    const a = { price: 24000, fees: 600, tax: 1500, protection: '', protectionPrice: 0, down: 2000, tradeAllowance: null, funding: 'dealer', term: null, apr: null, conditions: '', expiresOn: '2099-01-01', stock: '' };
    expect(answerSchema.safeParse(a).success).toBe(false);
    expect(answerSchema.safeParse({ ...a, term: 60, apr: 6.9 }).success).toBe(true);
    expect(answerSchema.safeParse({ ...a, funding: 'credit_union' }).success).toBe(true);
    expect(answerSchema.safeParse({ ...a, funding: 'cash', otd: 1 }).success).toBe(false);
  });
});

describe('offer numbers', () => {
  it('uses the existing payment calculator with the dealer\'s own APR and term', () => {
    const m = offerMath(offer({}));
    expect(m.due).toBe(24100); expect(m.payment).toBe(monthlyPayment(24100, 6.9, 60));
    expect(m.totalCost).toBeCloseTo(2000 + (m.payment ?? 0) * 60, 2); expect(m.interest).toBeCloseTo((m.payment ?? 0) * 60 - 24100, 2);
  });
  it('never invents a rate or payment for cash or the shopper\'s own lender, and never treats a missing trade value as money', () => {
    expect(offerMath(offer({ funding: 'credit_union', apr: null, term: null }))).toEqual({ due: 24100, payment: null, interest: null, totalCost: 26100, beforeOwnLender: true });
    expect(offerMath(offer({ funding: 'cash', apr: null, term: null, trade_allowance: 3000 }))).toMatchObject({ due: 21100, payment: null, totalCost: 23100, beforeOwnLender: false });
    expect(requestEstimate(24000, 2000, 60, null)).toBeNull(); expect(requestEstimate(null, 0, 60, 5)).toBeNull(); expect(requestEstimate(24000, 2000, null, 5)).toBeNull();
    expect(requestEstimate(24000, 2000, 60, 5)).toEqual({ payment: monthlyPayment(22000, 5, 60), complete: false });
  });
  it('orders offers neutrally by total cost, expired last, and compares only a known payment with the stated budget', () => {
    const rows = [{ dealer: 'B', offer: offer({ id: 'b', otd: 30000 }) }, { dealer: 'A', offer: offer({ id: 'a', otd: 20000, expired: true }) }, { dealer: 'C', offer: offer({ id: 'c', funding: 'cash', apr: null, term: null, otd: 25000 }) }];
    const sorted = compareOffers(rows, 450);
    expect(sorted.map(r => r.dealer)).toEqual(['C', 'B', 'A']);
    expect(sorted.map(r => r.fits)).toEqual([null, false, true]);
    expect(compareOffers(rows, null).every(r => r.fits === null)).toBe(true);
  });
});

describe('limits and display', () => {
  it('shows the monthly limit and withheld totals plainly', () => {
    expect(capView(10, 3)).toEqual({ remaining: 7, full: false }); expect(capView(10, 12)).toEqual({ remaining: 0, full: true });
    expect(totalText(null)).toBe('Fewer than 5'); expect(totalText(undefined)).toBe('Fewer than 5'); expect(totalText(12)).toBe('12');
  });
  it('drops unexpected data and passes through only known refusals', () => {
    expect(readRequests([{ id: 'r', status: 'open' }])).toEqual([]); expect(readRequests('nope')).toEqual([]);
    expect(networkError('Confirm before sending your request', 'x')).toBe('Confirm before sending your request');
    expect(networkError('relation "network_requests" does not exist', 'Please try again.')).toBe('Please try again.');
  });
});
