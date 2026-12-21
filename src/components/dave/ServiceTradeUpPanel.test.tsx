import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('@/lib/dave/trade-up.functions', () => ({ tradeUpOptions: vi.fn(), tradeUpConfirm: vi.fn() }));
import { ServiceTradeUpPanel } from './ServiceTradeUpPanel';
import { TradeUpReviewCard } from '@/components/crm/TradeUpReviewCard';
import { parseTradeUpSummary } from '@/lib/dave/trade-up';
import { confirmTradeUp, type TradeUpBackend, type TradeUpVehicle } from '@/lib/dave/trade-up.server';

/** Synthetic fixture only: an in-memory store stands in for the dealership backend. No real VIN, customer or sign. */
const DEALER = 'synthetic-dealer', VIN = '3VV3B7AX0PM000001', token = 'a'.repeat(16), secret = 'c'.repeat(64);
const vehicle: TradeUpVehicle = { id: '11111111-1111-4111-8111-111111111111', token, title: '2023 Volkswagen Atlas SE', stock: 'SYN-001', vin: VIN, price: 30000, mileage: 21000, condition: 'used', facts: { seats: '7', drivetrain: 'AWD' }, listed: ['Heated seats'], offer: { dealershipId: DEALER, vin: VIN, condition: 'used', year: 2023, make: 'Volkswagen', model: 'Atlas' } };
function fixture(fail = 0) {
  const queue: Record<string, unknown>[] = [];
  let failures = fail;
  const b: TradeUpBackend = { scope: async () => ({ dealerId: DEALER, submitted: queue.length > 0 }), vehicle: async (_d, t) => (t === token ? vehicle : null), offers: async () => [], submit: async input => { if (failures-- > 0) throw new Error('network'); queue.push(input as Record<string, unknown>); return true; } };
  const options = vi.fn(async () => ({ submitted: queue.length > 0, vehicle: { token, title: vehicle.title, stock: vehicle.stock, vin: VIN, price: 30000, mileage: 21000, condition: 'used', facts: vehicle.facts, listed: vehicle.listed }, currentDecoded: null, rates: [], offers: [], rebate: 0 }));
  const confirm = vi.fn(async ({ data }: { data: Parameters<typeof confirmTradeUp>[1] }) => confirmTradeUp(b, data));
  return { queue, api: { options, confirm } as never, options, confirm };
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function compare(f: ReturnType<typeof fixture>, onQueued = vi.fn()) {
  render(<ServiceTradeUpPanel secret={secret} activeToken={token} dealer="Synthetic Motors" assistant="D.A.V.E." queued={false} onQueued={onQueued} onBrowse={vi.fn()} api={f.api} />);
  expect(screen.queryByLabelText('Year')).toBeNull(); // nothing is asked before the shopper opts in
  fireEvent.click(screen.getByLabelText('Yes, show me a keep vs upgrade comparison'));
  type('Year', '2019'); type('Make', 'Volkswagen'); type('Model', 'Tiguan'); type('Miles', '61000');
  type('Current monthly payment', '410'); type('Months left', '24');
  type('Down payment', '2000'); type('APR to illustrate (%)', '6'); type('Term to illustrate (months)', '60');
  fireEvent.click(screen.getByRole('button', { name: 'Show comparison' }));
  await screen.findByRole('article', { name: 'Upgrade' });
  return onQueued;
}
afterEach(cleanup);

describe('service trade-up, shopper to manager (synthetic fixture)', () => {
  it('shows keep beside upgrade without assuming equity, taxes or features', async () => {
    const f = fixture(); await compare(f);
    const keep = within(screen.getByRole('article', { name: 'Keep' })), up = within(screen.getByRole('article', { name: 'Upgrade' }));
    expect(keep.getByText('2019 Volkswagen Tiguan')).toBeTruthy();
    expect(keep.getByText('$9,840')).toBeTruthy();
    expect(up.getByText(/2023 Volkswagen Atlas SE · Stock SYN-001/)).toBeTruthy();
    expect(up.getByText('not assumed to be zero')).toBeTruthy();
    expect(up.getByText('Needs appraisal')).toBeTruthy();
    expect(up.getAllByText('Not included')).toHaveLength(2);
    expect(screen.getByText(/leaves out your trade/)).toBeTruthy();
    expect(screen.getByText('Trade value (needs an appraisal)')).toBeTruthy();
    expect(screen.getByRole('table').textContent).toMatch(/Seats.*Not verified.*7/);
    expect((document.body.textContent ?? '').replace(/This is not a financing offer[^.]*\./, '')).not.toMatch(/you(?:'ll| will)? save|approved for|guaranteed/i);
    expect(f.queue).toHaveLength(0);
  });
  it('sends nothing without consent, then one summary the manager sees as needing review', async () => {
    const f = fixture(); const onQueued = await compare(f);
    type('Name', 'Synthetic Shopper'); type('Email', 'shopper@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Have a manager confirm these numbers' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Tick the box.*Nothing was sent/);
    expect(f.confirm).not.toHaveBeenCalled(); expect(f.queue).toHaveLength(0);
    fireEvent.click(screen.getByLabelText(/I agree to share this summary/));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(onQueued).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Nothing is confirmed yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /manager confirm/ })).toBeNull(); // no second send from the screen
    expect(f.queue).toHaveLength(1);
    // Manager side: the stored submission is all the review card receives.
    const summary = parseTradeUpSummary(f.queue[0]!['tradeUp']);
    expect(summary).not.toBeNull();
    cleanup(); render(<TradeUpReviewCard summary={summary!} />);
    const card = within(screen.getByRole('region', { name: 'Service trade-up summary' }));
    expect(card.getByText('Needs manager review')).toBeTruthy();
    expect(card.getByText('SYN-001')).toBeTruthy(); expect(card.getByText(VIN)).toBeTruthy();
    expect(card.getByText('Unknown — not assumed')).toBeTruthy();
    expect(card.getByText(/Shown without the trade/)).toBeTruthy();
    expect(card.getByText('Lender approval')).toBeTruthy();
    expect(card.queryByRole('button')).toBeNull(); // read-only: no outreach or sync from here
  });
  it('keeps a visible error and lets the shopper retry without duplicating', async () => {
    const f = fixture(1); await compare(f);
    type('Name', 'Synthetic Shopper'); type('Phone', '2145550100');
    fireEvent.click(screen.getByLabelText(/I agree to share this summary/));
    fireEvent.click(screen.getByRole('button', { name: 'Have a manager confirm these numbers' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not reach.*Nothing was sent/);
    expect(f.queue).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/Nothing is confirmed yet/);
    expect(f.queue).toHaveLength(1);
  });
});
