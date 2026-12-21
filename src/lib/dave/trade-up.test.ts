import { describe, expect, it, vi } from 'vitest';
import { monthlyPayment } from '@/lib/deals/math';
import { decideServiceOffers, draftVins, emptyOfferDraft, featureDifferences, keepVsUpgrade, parseTradeUpSummary, tradeUpSummary, validateServiceOffer, type CurrentVehicle, type ServiceOffer, type UpgradeInputs } from './trade-up';
import { confirmTradeUp, offerFromRow, type TradeUpBackend, type TradeUpVehicle } from './trade-up.server';

const DEALER = 'dealer-a', VINA = '3VV3B7AX0PM000001';
const current: CurrentVehicle = { year: 2019, make: 'Volkswagen', model: 'Tiguan', vin: '', miles: 61000, condition: 'good', payoff: 9000, payment: 410, remainingTerm: 24, improve: 'More room' };
const inputs: UpgradeInputs = { down: 2000, tax: 1875, fees: 500, apr: 6, term: 60, tradeValue: 12000 };

describe('keep vs upgrade', () => {
  it('uses the entered figures and shows equity separately from payoff', () => {
    const r = keepVsUpgrade(current, 30000, inputs);
    expect(r.kind).toBe('all_in');
    expect(r.upgrade.equity).toBe(3000);
    expect(r.upgrade.financed).toBe(27375);
    expect(r.upgrade.monthly).toBe(monthlyPayment(27375, 6, 60));
    expect(r.upgrade.totalOfPayments).toBeCloseTo((r.upgrade.monthly ?? 0) * 60, 2);
    expect(r.keep.remainingTotal).toBe(9840);
    expect(r.missing).toEqual([]);
    expect(r.label).toMatch(/your own estimate until a manager confirms/);
  });
  it('never treats an unknown payoff or trade value as zero equity', () => {
    for (const r of [keepVsUpgrade({ ...current, payoff: null }, 30000, inputs), keepVsUpgrade(current, 30000, { ...inputs, tradeValue: null })]) {
      expect(r.kind).toBe('excluding_trade');
      expect(r.upgrade.equity).toBeNull();
      expect(r.upgrade.financed).toBe(30375); // price + tax + fees - down, trade left out entirely
      expect(r.label).toMatch(/leaves out your trade/);
      expect(r.note).toBeNull();
    }
    expect(keepVsUpgrade({ ...current, payoff: null }, 30000, inputs).missing).toContain('Loan payoff on your current car');
    expect(keepVsUpgrade(current, 30000, { ...inputs, tradeValue: null }).missing).toContain('Trade value (needs an appraisal)');
  });
  it('labels missing taxes or fees instead of presenting an all-in payment', () => {
    const r = keepVsUpgrade(current, 30000, { ...inputs, tax: null });
    expect(r.kind).toBe('excluding_unknowns');
    expect(r.missing).toContain('Taxes');
    expect(r.upgrade.financed).toBe(25500);
    expect(r.note).toBeNull();
  });
  it('shows no payment without a chosen APR, term or listed price', () => {
    for (const r of [keepVsUpgrade(current, 30000, { ...inputs, apr: null }), keepVsUpgrade(current, 30000, { ...inputs, term: null }), keepVsUpgrade(current, null, inputs)]) {
      expect(r.kind).toBe('none'); expect(r.upgrade.monthly).toBeNull(); expect(r.error).toBeNull();
    }
    expect(keepVsUpgrade(current, 30000, { ...inputs, apr: 40 }).error).toMatch(/APR/);
  });
  it('adds negative equity to the amount financed and says so', () => {
    const r = keepVsUpgrade({ ...current, payoff: 11000 }, 30000, { ...inputs, tradeValue: 8000 });
    expect(r.upgrade.equity).toBe(-3000);
    expect(r.upgrade.negativeEquity).toBe(3000);
    expect(r.upgrade.financed).toBe(33375);
  });
  it('never frames a lower payment on a longer term as a saving', () => {
    const r = keepVsUpgrade({ ...current, payment: 900 }, 30000, { ...inputs, term: 84 });
    expect(r.upgrade.monthly).toBeLessThan(900);
    expect(r.note).toMatch(/not a saving by itself — this term is longer/);
    expect(r.note).toMatch(/Total of payments/);
    for (const text of [r.note ?? '', r.label]) expect(text.replace('not a saving by itself', '')).not.toMatch(/sav(e|es|ing|ings)\b/i);
    const higher = keepVsUpgrade({ ...current, payment: 100 }, 30000, inputs);
    expect(higher.note).toMatch(/higher than the payment you entered/);
  });
  it('subtracts only an applied approved rebate from the price', () => {
    expect(keepVsUpgrade(current, 30000, inputs, 500).upgrade.financed).toBe(26875);
    expect(keepVsUpgrade(current, 30000, inputs, 500).upgrade.netPrice).toBe(29500);
  });
});

describe('VIN-grounded feature rows', () => {
  const upgrade = { seats: '7', 'seat rows': '3', drivetrain: 'AWD', 'decoded trim': 'SE', 'assembled in': 'MEXICO' };
  it('lists only details decoded for the replacement VIN and invents nothing', () => {
    const rows = featureDifferences(null, upgrade);
    expect(rows.map(r => r.label)).toEqual(['Seats', 'Seat rows', 'Drivetrain']);
    expect(rows.every(r => r.current === null && r.differs === null)).toBe(true);
    expect(JSON.stringify(rows)).not.toMatch(/sunroof|leather|horsepower/i);
  });
  it('compares against the current car only when its VIN was decoded', () => {
    const rows = featureDifferences({ seats: '5', drivetrain: 'AWD' }, upgrade);
    expect(rows.find(r => r.label === 'Seats')).toMatchObject({ current: '5', upgrade: '7', differs: true });
    expect(rows.find(r => r.label === 'Drivetrain')).toMatchObject({ differs: false });
    expect(rows.find(r => r.label === 'Seat rows')).toMatchObject({ current: null, differs: null });
  });
  it('shows nothing when the replacement has no verified sheet', () => { expect(featureDifferences({ seats: '5' }, null)).toEqual([]); });
});

const offer = (o: Partial<ServiceOffer> = {}): ServiceOffer => ({ id: 'o1', dealershipId: DEALER, category: 'upgrade_rebate', title: 'Service upgrade rebate', terms: '$500 toward this vehicle.', disclaimer: 'One per household.', amount: 500, eligibility: { vins: [VINA], rule: null }, stacking: 'none', approved: true, approvedAt: '2026-12-01T00:00:00Z', startsOn: '2026-12-01', endsOn: '2026-12-31', ...o });
const car = { dealershipId: DEALER, vin: VINA, condition: 'used', year: 2023, make: 'Volkswagen', model: 'Atlas' };
const TODAY = '2026-12-21';
describe('dealer service offers', () => {
  it('applies an approved, in-date rebate for the listed VIN', () => {
    const r = decideServiceOffers([offer()], car, TODAY);
    expect(r.rebate).toBe(500);
    expect(r.offers[0]).toMatchObject({ status: 'applied', terms: '$500 toward this vehicle.', disclaimer: 'One per household.' });
  });
  it('rejects expired, not-yet-effective, unapproved, undated and other-dealership offers', () => {
    for (const o of [offer({ endsOn: '2026-12-20' }), offer({ startsOn: '2026-12-22' }), offer({ approved: false }), offer({ approvedAt: null }), offer({ startsOn: null }), offer({ dealershipId: 'dealer-b' })])
      expect(decideServiceOffers([o], car, TODAY)).toEqual({ offers: [], rebate: 0 });
  });
  it('does not apply a rebate to a car outside its VINs or rule', () => {
    expect(decideServiceOffers([offer()], { ...car, vin: '3VV3B7AX0PM000002' }, TODAY).offers).toEqual([]);
    expect(decideServiceOffers([offer({ eligibility: { vins: [], rule: { condition: 'certified' } } })], car, TODAY).offers).toEqual([]);
    expect(decideServiceOffers([offer({ eligibility: { vins: [], rule: { make: 'volkswagen', minYear: 2022 } } })], car, TODAY).rebate).toBe(500);
  });
  it('labels for review and never applies when eligibility or evidence is missing', () => {
    const terms = '$500 off any Atlas for service customers';
    for (const o of [offer({ eligibility: null, terms }), offer({ eligibility: { vins: [], rule: null }, terms }), offer({ amount: null })]) {
      const r = decideServiceOffers([o], car, TODAY);
      expect(r.rebate).toBe(0); expect(r.offers[0]?.status).toBe('review');
    }
    const unknown = decideServiceOffers([offer({ eligibility: { vins: [], rule: { condition: 'certified' } } })], { ...car, condition: null }, TODAY);
    expect(unknown).toMatchObject({ rebate: 0, offers: [{ status: 'review' }] });
  });
  it('does not stack by default and adds only offers all marked stackable', () => {
    const two = [offer(), offer({ id: 'o2', amount: 250 })];
    const blocked = decideServiceOffers(two, car, TODAY);
    expect(blocked.rebate).toBe(0); expect(blocked.offers.map(o => o.status)).toEqual(['review', 'review']);
    expect(decideServiceOffers([two[0]!, { ...two[1]!, stacking: 'stackable' }], car, TODAY).rebate).toBe(0);
    expect(decideServiceOffers(two.map(o => ({ ...o, stacking: 'stackable' as const })), car, TODAY).rebate).toBe(750);
  });
  it('never presents a CPO candidate as certified or changes numbers for acquisition/service offers', () => {
    const r = decideServiceOffers([offer({ id: 'c', category: 'cpo_candidate', amount: 1000 }), offer({ id: 'u', category: 'used_acquisition', amount: 300 }), offer({ id: 's', category: 'service', amount: 40 })], car, TODAY);
    expect(r.rebate).toBe(0);
    expect(r.offers.map(o => o.status)).toEqual(['review', 'review', 'info']);
    expect(r.offers[0]?.reason).toMatch(/No vehicle is certified until/);
  });
  it('requires documented eligibility in the manager form and reads stored rows strictly', () => {
    expect(validateServiceOffer(emptyOfferDraft)).toContain('Choose a category');
    const d = { ...emptyOfferDraft, category: 'upgrade_rebate' as const, title: 'T', terms: 'X', disclaimer: 'D', startsOn: '2026-12-01' };
    expect(validateServiceOffer(d)).toEqual(['An upgrade rebate needs an amount', 'List the eligible VINs or a matching rule']);
    expect(validateServiceOffer({ ...d, amount: 500, vins: 'short' })).toEqual(['Each VIN must be 17 characters']);
    expect(validateServiceOffer({ ...d, amount: 500, vins: `${VINA}, ${VINA.toLowerCase()}` })).toEqual([]);
    expect(draftVins(`${VINA}\n${VINA.toLowerCase()}`)).toEqual([VINA]);
    const row = { id: 'r', dealership_id: DEALER, service_category: null, title: 'General promo', details: '', disclaimer: '', amount: null, eligibility: null, stacking: null, approved: true, approved_at: null, starts_on: null, ends_on: null };
    expect(offerFromRow(row)).toBeNull(); // general marketing promotions are never service offers
    expect(offerFromRow({ ...row, service_category: 'upgrade_rebate', eligibility: 'any Atlas' })?.eligibility).toBeNull();
  });
});

const vehicle: TradeUpVehicle = { id: '11111111-1111-4111-8111-111111111111', token: 'a'.repeat(16), title: '2023 Volkswagen Atlas SE', stock: 'SYN-001', vin: VINA, price: 30000, mileage: 21000, condition: 'used', facts: { seats: '7' }, listed: [], offer: car };
function backend(over: Partial<TradeUpBackend> = {}) {
  const submit = vi.fn(async (_input: Record<string, unknown>) => true);
  const b: TradeUpBackend = { scope: async () => ({ dealerId: DEALER, submitted: false }), vehicle: async (d, t) => (d === DEALER && t === vehicle.token ? vehicle : null), offers: async () => [offer()], submit: submit as unknown as TradeUpBackend['submit'], ...over };
  return { b, submit };
}
const request = { selected: vehicle.token, current, inputs, contact: { name: 'Synthetic Shopper', email: 'shopper@example.test', phone: '' }, consent: true };
describe('have a manager confirm these numbers', () => {
  it('sends one minimal summary for manager review through the existing submission', async () => {
    const { b, submit } = backend();
    await expect(confirmTradeUp(b, request, new Date('2026-12-21T15:00:00Z'))).resolves.toEqual({ queued: true, duplicate: false });
    expect(submit).toHaveBeenCalledTimes(1);
    const sent = submit.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent).toMatchObject({ consent: true, vehicleId: vehicle.id, appointmentKind: 'none', requestedTime: '', tradeConsent: true });
    expect(String(sent['interest'])).toMatch(/NEEDS MANAGER REVIEW.*stock SYN-001.*No appointment promised/);
    const s = parseTradeUpSummary(sent['tradeUp']);
    expect(s).toMatchObject({ status: 'needs_manager_review', vehicle: { stock: 'SYN-001', vin: VINA, price: 30000 }, result: { kind: 'all_in', rebate: 500, equity: 3000 }, offers: [{ status: 'applied' }], missing: [] });
    expect(JSON.stringify(s)).not.toMatch(/shopper@example\.test|Synthetic Shopper/);
    expect(new TextEncoder().encode(JSON.stringify(sent)).length).toBeLessThan(3500);
  });
  it('fails safely without consent, a selected eligible car or a manager, and sends nothing', async () => {
    const none = backend();
    await expect(confirmTradeUp(none.b, { ...request, consent: false })).rejects.toThrow(/Nothing was sent/);
    await expect(confirmTradeUp(none.b, { ...request, selected: null })).rejects.toThrow(/Choose a car.*Nothing was sent/);
    await expect(confirmTradeUp(none.b, { ...request, selected: 'b'.repeat(16) })).rejects.toThrow(/no longer available.*Nothing was sent/);
    await expect(confirmTradeUp(none.b, { ...request, contact: { name: 'A', email: '', phone: '' } })).rejects.toThrow(/Nothing was sent/);
    expect(none.submit).not.toHaveBeenCalled();
    const noManager = backend({ submit: async () => { throw new Error('No authorized team is configured'); } });
    await expect(confirmTradeUp(noManager.b, request)).rejects.toThrow(/No manager is set up.*Nothing was sent/);
    const offSign = backend({ scope: async () => { throw new Error('Service trade-up is not available on this sign.'); } });
    await expect(confirmTradeUp(offSign.b, request)).rejects.toThrow(/not available on this sign/);
    expect(offSign.submit).not.toHaveBeenCalled();
  });
  it('does not send a second request for the same chat and allows a retry after a failure', async () => {
    const dup = backend({ scope: async () => ({ dealerId: DEALER, submitted: true }) });
    await expect(confirmTradeUp(dup.b, request)).resolves.toEqual({ queued: true, duplicate: true });
    expect(dup.submit).not.toHaveBeenCalled();
    let calls = 0;
    const flaky = backend({ submit: async () => { if (++calls === 1) throw new Error('network'); return true; } });
    await expect(confirmTradeUp(flaky.b, request)).rejects.toThrow(/could not reach.*Nothing was sent.*try again/);
    await expect(confirmTradeUp(flaky.b, request)).resolves.toMatchObject({ queued: true });
  });
  it('recomputes on the server and keeps unknowns unknown in the shared summary', async () => {
    const { b, submit } = backend({ offers: async () => [] });
    await confirmTradeUp(b, { ...request, current: { ...current, payoff: null }, inputs: { ...inputs, tax: null } });
    const s = parseTradeUpSummary((submit.mock.calls[0]![0] as Record<string, unknown>)['tradeUp']);
    expect(s?.result).toMatchObject({ kind: 'excluding_trade', equity: null, rebate: 0 });
    expect(s?.missing).toEqual(expect.arrayContaining(['Taxes', 'Loan payoff on your current car']));
    expect(parseTradeUpSummary({ ...s, status: 'approved' })).toBeNull();
    expect(tradeUpSummary(vehicle, { ...current, improve: 'x'.repeat(400) }, inputs, keepVsUpgrade(current, 30000, inputs), [], 'now').current.improve).toHaveLength(160);
  });
});
