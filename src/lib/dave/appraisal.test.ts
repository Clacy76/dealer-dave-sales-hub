import { describe, expect, it } from 'vitest';
import { addPhoto, appraisalInterest, appraisalRecipient, appraisalRequest, appraisalRequestSchema, budgetFit, claimCase, comfortMax, customerView, decideProposal, designateRep, introAllowed, newCase, releaseOffer, saveDraft, workProposal, type Actor, type AppraisalInput, type DeskStaff } from './appraisal';
import { appraisalStatus, requestAppraisal } from './appraisal.server';
import { DESK, INVENTORY, OTHER_MGR, REP, STORE_A, STORE_B, USED, fixtureStore } from '@/test/appraisal-fixture';

/** Synthetic data only. */
const NOW = new Date('2026-12-21T15:00:00Z'), TODAY = '2026-12-21';
const sell: AppraisalInput = { intent: 'sell', year: 2019, make: 'Volkswagen', model: 'Tiguan', vin: '', miles: 61000, condition: 'good', roRef: 'RO-SYN-1', location: 'Service lounge', budget: null, introOptIn: false };
const trade: AppraisalInput = { ...sell, intent: 'trade', budget: { payment: 410, payoff: 9000, remainingTerm: 24, comfort: { kind: 'plus75', amount: null } } };
const contact = { name: 'Synthetic Shopper', email: 'shopper@example.test', phone: '' };
const mgr: Actor = { id: DESK, dealerId: STORE_A, manager: true }, rep: Actor = { id: REP, dealerId: STORE_A, manager: false }, outsider: Actor = { id: OTHER_MGR, dealerId: STORE_B, manager: true };
const open = (i = trade) => claimCase(newCase('case-1', STORE_A, 'chat-1', appraisalRequest(i, NOW.toISOString()), DESK), mgr);
const drafted = (i = trade) => saveDraft(open(i), mgr, { amount: 12000, type: 'either', conditions: 'Subject to a clean title.', expiresOn: '2026-12-28' }, 'Rear bumper scuff; private.');
const numbers = { discount: 0, down: 2000, tax: 1800, fees: 400, apr: 6, term: 60, payoff: null };

describe('offer while I wait: request', () => {
  it('needs explicit consent and a way to reach the shopper, and sends nothing without them', async () => {
    const s = fixtureStore();
    await expect(requestAppraisal(s.backend('chat-1'), { request: sell, contact, consent: false })).rejects.toThrow(/Tick the box.*Nothing was sent/);
    await expect(requestAppraisal(s.backend('chat-1'), { request: sell, contact: { name: 'X', email: '', phone: '' }, consent: true })).rejects.toThrow(/Nothing was sent/);
    await expect(requestAppraisal(s.backend('chat-1'), { request: { ...sell, make: '', model: '', roRef: '' }, contact, consent: true })).rejects.toThrow(/which vehicle/);
    expect(s.queue).toHaveLength(0); expect(s.cases.size).toBe(0);
  });
  it('accepts sell-only with no replacement car, budget or finance details', async () => {
    const s = fixtureStore();
    expect(await requestAppraisal(s.backend('chat-1'), { request: sell, contact, consent: true }, NOW)).toEqual({ queued: true, duplicate: false, inChat: true });
    const sent = s.queue[0]?.input ?? {};
    expect(sent['vehicleId']).toBeNull(); expect(sent['appointmentKind']).toBe('none'); expect(sent['consent']).toBe(true);
    const brief = appraisalRequestSchema.parse(sent['appraisal']);
    expect(brief).toMatchObject({ intent: 'sell', budget: null, roRef: 'RO-SYN-1', status: 'needs_appraisal', introOptIn: false });
    expect(JSON.stringify(sent)).not.toMatch(/credit|score|ssn/i);
    expect(String(sent['interest'])).toMatch(/NEEDS APPRAISAL \(sell only, no replacement needed\).*no amount promised/i);
    expect(appraisalInterest(brief).length).toBeLessThanOrEqual(300);
  });
  it('creates one task for one recipient however often it is retried', async () => {
    const s = fixtureStore({ failSubmits: 1 });
    await expect(requestAppraisal(s.backend('chat-1'), { request: trade, contact, consent: true })).rejects.toThrow(/could not reach.*Nothing was sent.*try again/);
    expect(s.queue).toHaveLength(0);
    await requestAppraisal(s.backend('chat-1'), { request: trade, contact, consent: true });
    expect((await requestAppraisal(s.backend('chat-1'), { request: trade, contact, consent: true })).duplicate).toBe(true);
    expect(s.queue).toHaveLength(1); expect(s.cases.size).toBe(1);
    expect([...s.cases.values()][0]?.assignedTo).toBe(DESK);
  });
  it('routes to the configured used-car manager, else the desk, never both, and fails safely with no manager', async () => {
    const staff: DeskStaff[] = [{ id: DESK, dealerId: STORE_A, active: true, manager: true, owner: true }, { id: USED, dealerId: STORE_A, active: true, manager: true }, { id: OTHER_MGR, dealerId: STORE_B, active: true, manager: true }, { id: REP, dealerId: STORE_A, active: true, manager: false }];
    expect(appraisalRecipient(STORE_A, staff, USED)).toEqual({ id: USED, via: 'used_car' });
    expect(appraisalRecipient(STORE_A, staff, null)).toEqual({ id: DESK, via: 'desk' });
    expect(appraisalRecipient(STORE_A, staff, OTHER_MGR)).toEqual({ id: DESK, via: 'desk' }); // another store's manager is never used
    expect(appraisalRecipient(STORE_A, staff, REP)).toEqual({ id: DESK, via: 'desk' }); // a salesperson is not a desk
    expect(appraisalRecipient(STORE_A, staff.map(x => ({ ...x, active: false })), USED)).toBeNull();
    const s = fixtureStore({ usedCarManager: USED }); await requestAppraisal(s.backend('chat-1'), { request: sell, contact, consent: true });
    expect([...s.cases.values()].map(c => c.assignedTo)).toEqual([USED]);
    const none = fixtureStore({ managers: false });
    await expect(requestAppraisal(none.backend('chat-1'), { request: sell, contact, consent: true })).rejects.toThrow(/No manager is set up.*Nothing was sent/);
  });
  it('keeps offers in person while desk storage is off', async () => {
    const s = fixtureStore({ inChat: false });
    expect((await requestAppraisal(s.backend('chat-1'), { request: sell, contact, consent: true })).inChat).toBe(false);
    expect(await appraisalStatus(s.backend('chat-1'))).toEqual({ inChat: false, view: null });
  });
});

describe('offer while I wait: desk', () => {
  it('lets only a manager of the same store claim, and only the claimer work it', () => {
    const c = newCase('case-1', STORE_A, 'chat-1', appraisalRequest(sell, NOW.toISOString()), DESK);
    expect(() => claimCase(c, rep)).toThrow(/Only a manager/); expect(() => claimCase(c, outsider)).toThrow(/Only a manager/);
    const claimed = claimCase(c, mgr); expect(claimed.status).toBe('claimed'); expect(claimCase(claimed, mgr)).toBe(claimed);
    expect(() => claimCase(claimed, { id: USED, dealerId: STORE_A, manager: true })).toThrow(/Another manager/);
    expect(() => saveDraft(c, mgr, { amount: 1, type: 'purchase', conditions: '', expiresOn: '' }, '')).toThrow(/Claim this appraisal first/);
  });
  it('shows nothing until an explicit release, then exactly the released offer to the original session only', () => {
    const c = drafted(sell);
    expect(customerView(c, 'chat-1', STORE_A, TODAY)).toEqual({ status: 'waiting', offer: null, proposal: null });
    expect(() => releaseOffer(saveDraft(c, mgr, { amount: null, type: '', conditions: '', expiresOn: '' }, ''), mgr, NOW)).toThrow(/Enter the offer amount.*Nothing was released/);
    expect(() => releaseOffer(saveDraft(c, mgr, { amount: 9000, type: 'purchase', conditions: '', expiresOn: '2026-12-01' }, ''), mgr, NOW)).toThrow(/expiry date has passed/);
    const withPhoto = addPhoto(c, mgr, `${STORE_A}/appraisals/case-1/a.jpg`);
    expect(() => addPhoto(c, mgr, `${STORE_B}/appraisals/case-1/a.jpg`)).toThrow(/private folder/);
    const r = releaseOffer(withPhoto, mgr, NOW);
    const view = customerView(r, 'chat-1', STORE_A, TODAY);
    expect(view).toEqual({ status: 'released', proposal: null, offer: { amount: 12000, type: 'either', conditions: 'Subject to a clean title.', expiresOn: '2026-12-28', releasedAt: NOW.toISOString() } });
    expect(JSON.stringify(view)).not.toMatch(/bumper|appraisals\/|synthetic\.jpg|Rear|notes|photos|by/); // private notes, photos and staff ids never leave
    expect(customerView(r, 'chat-2', STORE_A, TODAY)).toBeNull(); // another session
    expect(customerView(r, 'chat-1', STORE_B, TODAY)).toBeNull(); // another store
    expect(customerView(r, 'chat-1', STORE_A, '2026-12-29')).toEqual({ status: 'expired', offer: null, proposal: null });
    // a sell-only offer stands alone: no car, no proposal, no budget needed
    expect(r.proposal).toBeNull(); expect(r.request.budget).toBeNull();
  });
  it('reads the customer comfort without inventing one', () => {
    expect(comfortMax(410, { kind: 'same', amount: null })).toBe(410); expect(comfortMax(410, { kind: 'plus75', amount: null })).toBe(485); expect(comfortMax(410, { kind: 'plus100', amount: null })).toBe(510);
    expect(comfortMax(null, { kind: 'other', amount: 450 })).toBe(450); expect(comfortMax(410, { kind: 'skip', amount: null })).toBeNull(); expect(comfortMax(null, { kind: 'plus75', amount: null })).toBeNull(); expect(comfortMax(410, null)).toBeNull();
    expect(budgetFit(485, 480).status).toBe('fits'); expect(budgetFit(485, 520.5)).toMatchObject({ status: 'above', gap: 35.5 });
    expect(budgetFit(null, 480).status).toBe('need_info'); expect(budgetFit(485, null).status).toBe('need_info');
  });
  it('holds an above-budget proposal, recalculates after an approved discount, and releases only on desk approval', () => {
    let c = releaseOffer(drafted(), mgr, NOW);
    c = workProposal(c, mgr, { ...numbers, vehicle: INVENTORY['SYN-001']! });
    // 30,000 + 1,800 + 400 − 2,000 down − (12,000 − 9,000) equity = 27,200 financed at 6% / 60
    expect(c.proposal).toMatchObject({ status: 'held', financed: 27200, equity: 3000, payoff: 9000, discount: 0 });
    expect(c.proposal?.monthly).toBeCloseTo(525.85, 1);
    expect(c.proposal?.fit).toMatchObject({ status: 'above' }); expect(c.proposal?.fit.gap).toBeCloseTo(40.85, 1);
    expect(c.proposal?.note).toMatch(/longer than the months left.*not a saving/);
    expect(customerView(c, 'chat-1', STORE_A, TODAY)?.proposal).toBeNull(); // held: the customer still sees only the appraisal offer
    c = workProposal(c, mgr, { ...numbers, discount: 2500, vehicle: INVENTORY['SYN-001']! });
    expect(c.proposal).toMatchObject({ status: 'held', financed: 24700, discount: 2500 }); expect(c.proposal?.fit.status).toBe('fits');
    expect(customerView(c, 'chat-1', STORE_A, TODAY)?.proposal).toBeNull();
    c = decideProposal(c, mgr, 'approve', NOW);
    const shown = customerView(c, 'chat-1', STORE_A, TODAY)?.proposal;
    expect(shown).toMatchObject({ title: '2023 Volkswagen Atlas SE', stock: 'SYN-001', price: 30000, discount: 2500, tax: 1800, fees: 400, down: 2000, apr: 6, term: 60, payoff: 9000, equity: 3000, financed: 24700 });
    expect(shown?.totalOfPayments).toBeCloseTo((shown?.monthly ?? 0) * 60, 1);
    expect(JSON.stringify(shown)).not.toMatch(/fit|gap|comfort/); // the internal fit read stays internal
    // recalculating again (a comparable car) puts it back on hold
    c = workProposal(c, mgr, { ...numbers, vehicle: INVENTORY['SYN-002']! });
    expect(c.proposal?.status).toBe('held'); expect(c.proposal?.vehicle?.stock).toBe('SYN-002'); expect(customerView(c, 'chat-1', STORE_A, TODAY)?.proposal).toBeNull();
    for (const a of ['no_fit', 'escalate'] as const) expect(customerView(decideProposal(c, mgr, a, NOW), 'chat-1', STORE_A, TODAY)?.proposal).toBeNull();
  });
  it('says need more info instead of guessing, and never approves an incomplete or unreleased proposal', () => {
    const noBudget = workProposal(releaseOffer(drafted({ ...trade, budget: null }), mgr, NOW), mgr, { ...numbers, payoff: 9000, vehicle: INVENTORY['SYN-001']! });
    expect(noBudget.proposal?.fit.status).toBe('need_info'); expect(noBudget.proposal?.monthly).not.toBeNull();
    const noPayoff = workProposal(releaseOffer(drafted({ ...trade, budget: { payment: 410, payoff: null, remainingTerm: 24, comfort: { kind: 'same', amount: null } } }), mgr, NOW), mgr, { ...numbers, vehicle: INVENTORY['SYN-001']! });
    expect(noPayoff.proposal).toMatchObject({ equity: null, monthly: null, financed: null }); expect(noPayoff.proposal?.fit.status).toBe('need_info'); // unknown payoff is never zero equity
    expect(() => decideProposal(noPayoff, mgr, 'approve', NOW)).toThrow(/needs a selected car, taxes, fees, APR and term/);
    const noTax = workProposal(releaseOffer(drafted(), mgr, NOW), mgr, { ...numbers, tax: null, vehicle: INVENTORY['SYN-001']! });
    expect(noTax.proposal?.note).toMatch(/not an all-in figure/); expect(() => decideProposal(noTax, mgr, 'approve', NOW)).toThrow(/taxes, fees/);
    const unreleased = workProposal(drafted(), mgr, { ...numbers, vehicle: INVENTORY['SYN-001']! });
    expect(() => decideProposal(unreleased, mgr, 'approve', NOW)).toThrow(/Release the appraisal offer/);
    expect(() => workProposal(drafted(), mgr, { ...numbers, discount: 40000, vehicle: INVENTORY['SYN-001']! })).toThrow(/Discount/);
    expect(() => decideProposal(drafted(), mgr, 'approve', NOW)).toThrow(/Work the numbers first/);
  });
  it('lets a manager name a same-store salesperson without permitting contact unless the shopper opted in', () => {
    const c = designateRep(drafted(), mgr, REP, [DESK, REP]);
    expect(c.repId).toBe(REP); expect(introAllowed(c)).toBe(false);
    expect(() => designateRep(c, mgr, OTHER_MGR, [DESK, REP])).toThrow(/from this dealership/); expect(() => designateRep(c, rep, REP, [DESK, REP])).toThrow(/Only a manager/);
    expect(introAllowed(open({ ...trade, introOptIn: true }))).toBe(true);
    expect(JSON.stringify(customerView(releaseOffer(c, mgr, NOW), 'chat-1', STORE_A, TODAY))).not.toContain(REP);
  });
});
