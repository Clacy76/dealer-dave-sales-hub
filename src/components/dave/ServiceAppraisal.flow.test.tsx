import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('@/lib/dave/appraisal.functions', () => ({ appraisalAsk: vi.fn(), appraisalCheck: vi.fn(), appraisalDeskCases: vi.fn(), appraisalDeskAct: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { ServiceAppraisalPanel } from './ServiceAppraisalPanel';
import { AppraisalDeskCard } from '@/components/crm/AppraisalDeskCard';
import { parseAppraisalRequest } from '@/lib/dave/appraisal';
import { DESK, OTHER_MGR, REP, STORE_A, STORE_B, fixtureStore } from '@/test/appraisal-fixture';

/** Shopper → manager → released offer, through the real components over a synthetic in-memory store (no database, no real sign). */
const secret = 'c'.repeat(64), people = [{ user_id: REP, name: 'Synthetic Rep' }];
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
function shopper(s: ReturnType<typeof fixtureStore>, chat = 'chat-1', store = STORE_A, onQueued = vi.fn()) {
  render(<ServiceAppraisalPanel secret={secret} dealer="Synthetic Motors" assistant="D.A.V.E." queued={false} onQueued={onQueued} api={s.shopper(chat, store) as never} />);
  return onQueued;
}
async function ask(s: ReturnType<typeof fixtureStore>, intent: 'sell' | 'trade' = 'sell') {
  const onQueued = shopper(s);
  type('I would like to', intent); type('Vehicle make', 'Volkswagen'); type('Vehicle model', 'Tiguan'); type('Vehicle year', '2019'); type('Repair order number (optional)', 'RO-SYN-1');
  if (intent === 'trade') { type('Monthly payment now', '410'); type('Approximate payoff', '9000'); type('Months remaining', '24'); type('What would make an upgrade worthwhile?', 'plus75'); }
  type('Your name', 'Synthetic Shopper'); type('Your email', 'shopper@example.test');
  fireEvent.click(screen.getByLabelText(/I agree to have Synthetic Motors appraise my vehicle/));
  click('Ask for my offer');
  await waitFor(() => expect(onQueued).toHaveBeenCalledTimes(1));
}
function desk(s: ReturnType<typeof fixtureStore>, actor = { id: DESK, dealerId: STORE_A, manager: true }, dealershipId = STORE_A) {
  const sent = s.queue[0]; if (!sent) throw new Error('nothing queued');
  const request = parseAppraisalRequest(sent.input['appraisal']); if (!request) throw new Error('no brief');
  return render(<AppraisalDeskCard request={request} conversationId={s.conv('chat-1')} dealershipId={dealershipId} userId={actor.id} people={people} api={s.desk(actor) as never} />);
}
afterEach(cleanup);

describe('offer while I wait, shopper to manager and back (synthetic fixture)', () => {
  it('sends nothing without consent and needs no replacement car for a sell-only request', async () => {
    const s = fixtureStore(); const onQueued = shopper(s);
    expect(screen.queryByLabelText('Monthly payment now')).toBeNull(); // sell-only is never asked about budget or finance
    expect(document.body.textContent).toMatch(/you do not need to pick another car.*No pressure\. Take your time\./);
    type('Vehicle make', 'Volkswagen'); type('Your name', 'Synthetic Shopper'); type('Your email', 'shopper@example.test');
    click('Ask for my offer');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Tick the box.*Nothing was sent/);
    expect(s.queue).toHaveLength(0); expect(onQueued).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(/credit score\?|your score/i);
  });
  it('runs sell-only end to end: request, claim, private photo and notes, explicit release, exact offer in the original chat only', async () => {
    const s = fixtureStore(); await ask(s);
    expect(s.queue).toHaveLength(1); expect(s.queue[0]?.input['vehicleId']).toBeNull();
    expect(screen.getByText(/No offer has been released yet/)).toBeTruthy();
    cleanup();
    desk(s);
    const card = within(await screen.findByRole('region', { name: 'Service appraisal request' }));
    expect(card.getByText('Needs appraisal')).toBeTruthy(); expect(card.getByText('Sell it')).toBeTruthy(); expect(card.getByText('RO-SYN-1')).toBeTruthy(); expect(card.getByText('Sell only — not asked')).toBeTruthy();
    click('Claim this appraisal');
    await screen.findByLabelText('Offer amount ($)');
    expect(screen.queryByText(/Upgrade worksheet/)).toBeNull(); // sell-only: no upgrade worksheet
    expect((screen.getByRole('button', { name: 'Release offer to customer' }) as HTMLButtonElement).disabled).toBe(true);
    type('Offer amount ($)', '12000'); type('Offer type', 'purchase'); type('Conditions shown to the customer (optional)', 'Subject to a clean title.'); type('Private notes (never shown to the customer)', 'Rear bumper scuff');
    fireEvent.change(screen.getByLabelText('Private photo'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    await screen.findByText(/1 private photo saved/);
    click('Save draft');
    await waitFor(() => expect([...s.cases.values()][0]?.draft.amount).toBe(12000));
    expect((await s.shopper('chat-1').check()).view).toEqual({ status: 'waiting', offer: null, proposal: null }); // a draft is not an offer
    fireEvent.click(screen.getByLabelText(/Show this exact amount/));
    click('Release offer to customer');
    await screen.findByText(/Released to the customer: \$12,000/);
    cleanup();
    // the same chat sees exactly the released offer; another chat and another store see nothing
    render(<ServiceAppraisalPanel secret={secret} dealer="Synthetic Motors" assistant="D.A.V.E." queued onQueued={vi.fn()} api={s.shopper('chat-1') as never} />);
    click('Already asked? Check for my offer');
    const offer = within(await screen.findByRole('region', { name: 'Your offer' }));
    expect(offer.getByText('$12,000')).toBeTruthy(); expect(offer.getByText('Purchase offer (sell to us)')).toBeTruthy(); expect(offer.getByText('Conditions: Subject to a clean title.')).toBeTruthy();
    expect(offer.getByText(/separate from any loan payoff, equity, payment illustration or financing.*not a financing approval.*No pressure\. Take your time\./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/bumper|synthetic\.jpg|appraisals\//);
    expect(screen.queryByRole('region', { name: 'Upgrade proposal' })).toBeNull();
    expect((await s.shopper('chat-2').check()).view).toBeNull();
    expect((await s.shopper('chat-1', STORE_B).check()).view).toBeNull();
  });
  it('keeps an above-budget upgrade on hold through recalculation until the desk approves it, with a named salesperson and no outreach', async () => {
    const s = fixtureStore(); await ask(s, 'trade'); cleanup();
    desk(s); fireEvent.click(await screen.findByRole('button', { name: 'Claim this appraisal' })); await screen.findByLabelText('Offer amount ($)');
    expect(screen.getByText('Up to $75 more a month')).toBeTruthy();
    type('Offer amount ($)', '12000'); type('Offer type', 'trade');
    fireEvent.click(screen.getByLabelText(/Show this exact amount/)); click('Release offer to customer');
    await screen.findByText(/Released to the customer/);
    type('Stock number of the car', 'SYN-001'); type('Down payment ($)', '2000'); type('Taxes ($)', '1800'); type('Fees ($)', '400'); type('APR (%)', '6'); type('Term (months)', '60');
    click('Work the numbers');
    const fit = within(await screen.findByLabelText('Budget fit'));
    expect(fit.getByText(/Above budget by \$40\.8\d\/mo/)).toBeTruthy(); expect(fit.getByText(/On hold — the customer cannot see it/)).toBeTruthy();
    expect((await s.shopper('chat-1').check()).view?.proposal).toBeNull();
    type('Approved discount ($)', '2500'); click('Recalculate');
    await waitFor(() => expect(within(screen.getByLabelText('Budget fit')).getByText('Fits')).toBeTruthy());
    expect((await s.shopper('chat-1').check()).view?.proposal).toBeNull(); // still held after the recalculation
    type('Stock number of the car', 'NOPE'); click('Recalculate');
    expect((await screen.findByRole('alert')).textContent).toMatch(/not an available car at this dealership/);
    type('Stock number of the car', 'SYN-001'); click('Recalculate');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    click('Approve for the customer to see');
    await screen.findByText(/Approved — shown to the customer/);
    type('Salesperson for after the appraisal', REP);
    await waitFor(() => expect([...s.cases.values()][0]?.repId).toBe(REP));
    expect(screen.getByText(/no introduction, outreach or appointment unless the customer asks/)).toBeTruthy();
    expect(s.queue).toHaveLength(1); // designating a rep sent nothing
    cleanup();
    render(<ServiceAppraisalPanel secret={secret} dealer="Synthetic Motors" assistant="D.A.V.E." queued onQueued={vi.fn()} api={s.shopper('chat-1') as never} />);
    click('Already asked? Check for my offer');
    const p = within(await screen.findByRole('region', { name: 'Upgrade proposal' }));
    expect(p.getByText(/2023 Volkswagen Atlas SE · Stock SYN-001/)).toBeTruthy(); expect(p.getByText('−$2,500')).toBeTruthy(); expect(p.getByText('60 months')).toBeTruthy(); expect(p.getByText('$24,700')).toBeTruthy();
    expect(p.getByText(/With approved credit.*subject to lender approval.*not a guaranteed payment.*No pressure\. Take your time\./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Fits|Above budget|Synthetic Rep|you(?:'ll| will)? save|approved for/i);
  });
  it('gives another store’s manager and a salesperson nothing to work', async () => {
    const s = fixtureStore(); await ask(s); cleanup();
    desk(s, { id: OTHER_MGR, dealerId: STORE_B, manager: true }, STORE_A);
    await screen.findByText(/No desk record was opened/);
    expect(screen.queryByRole('button', { name: 'Claim this appraisal' })).toBeNull();
    cleanup();
    desk(s, { id: REP, dealerId: STORE_A, manager: false });
    await screen.findByText(/No desk record was opened/);
    await expect(s.desk({ id: REP, dealerId: STORE_A, manager: false }).act({ data: { id: [...s.cases.keys()][0] ?? '', action: { do: 'claim' } } })).rejects.toThrow(/Only a manager/);
    await expect(s.desk({ id: OTHER_MGR, dealerId: STORE_B, manager: true }).act({ data: { id: [...s.cases.keys()][0] ?? '', action: { do: 'claim' } } })).rejects.toThrow(/not available to you/);
  });
  it('says the offer comes in person while in-chat release is switched off, and shows a visible retry on failure', async () => {
    const s = fixtureStore({ inChat: false, failSubmits: 1 }); const onQueued = shopper(s);
    type('Vehicle make', 'Volkswagen'); type('Your name', 'Synthetic Shopper'); type('Your phone', '555-0100');
    fireEvent.click(screen.getByLabelText(/I agree to have Synthetic Motors appraise/));
    click('Ask for my offer');
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not reach the dealership team.*Nothing was sent.*try again/);
    click('Try again');
    await waitFor(() => expect(onQueued).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/bring your offer to you in person/)).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Check for my offer' })).toBeNull();
    expect(s.queue).toHaveLength(1);
  });
});
