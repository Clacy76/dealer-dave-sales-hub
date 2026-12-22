import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a> }));
vi.mock('@/lib/network/network.functions', () => ({ networkRequests: vi.fn(), networkSend: vi.fn(), networkSelect: vi.fn(), networkWithdraw: vi.fn(), networkAltDealers: vi.fn(), networkDealer: vi.fn(), networkDealerSave: vi.fn(), networkRespond: vi.fn(), networkQueue: vi.fn(), networkReview: vi.fn(), networkLanding: vi.fn(), networkAttribute: vi.fn(), networkEnroll: vi.fn(), networkMyOrgs: vi.fn() }));
vi.mock('@/lib/garage/garage.functions', () => ({ garageSave: vi.fn() }));
const shopper = { verified: true, loading: false, user: { id: 'u1' } as { id: string } | null };
vi.mock('@/components/garage/Garage', () => ({ useVerifiedShopper: () => shopper }));
vi.mock('@/components/garage/GarageVerify', () => ({ GarageVerify: () => <p>Email code step</p> }));
import * as fns from '@/lib/network/network.functions';
import { garageSave } from '@/lib/garage/garage.functions';
import { NetworkGaragePanel } from './NetworkGaragePanel';
import { DealerNetwork } from './DealerNetwork';
import { NetworkApprovalQueue } from './NetworkApprovalQueue';
import { NetworkJoin } from './NetworkJoin';
import type { GarageCard } from '@/lib/garage/garage';
import type { Offer } from '@/lib/network/network';

/** Real screens over made-up answers from the server functions. No database, store, vehicle or person is real. */
const f = fns as unknown as Record<keyof typeof fns, ReturnType<typeof vi.fn>>;
const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const card = (token: string, title: string, dealer: string, state: GarageCard['state'] = 'available'): GarageCard => ({ id: token, token, savedAt: '2026-12-01', notes: 'PRIVATE NOTE never sent', dealer, title, stock: 'SYN', state, price: 24000, photo: null });
const cards = [card('aaaaaaaa01', '2025 Synthetic Sedan', 'Synthetic Motors'), card('bbbbbbbb01', '2023 Synthetic Coupe', 'Example Auto'), card('cccccccc01', '2020 Synthetic Van', 'Example Auto', 'sold')];
const offer = (o: Partial<Offer>): Offer => ({ id: '00000000-0000-4000-8000-0000000000a1', kind: 'offer', title: '2025 Synthetic Sedan', stock: 'SYN-1', price: 24000, fees: 600, tax: 1500, protection: null, protection_price: 0, otd: 26100, down: 2000, trade_allowance: null, funding: 'dealer', term: 60, apr: 6.9, conditions: 'Subject to availability.', expires_on: '2099-01-01', expired: false, ...o });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
beforeEach(() => { shopper.verified = true; shopper.user = { id: 'u1' }; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Bid for My Business in My Garage', () => {
  it('shows nothing while the network is not released', async () => {
    f.networkRequests.mockResolvedValue({ ready: false, requests: [] });
    const { container } = wrap(<NetworkGaragePanel cards={cards} userId="u1" />);
    await waitFor(() => expect(f.networkRequests).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
  it('sends only after the shopper confirms, for the cars they picked, with no contact details or notes', async () => {
    f.networkRequests.mockResolvedValue({ ready: true, requests: [] });
    f.networkSend.mockResolvedValue({ request: 'r1', repeat: false, results: [{ token: 'aaaaaaaa01', sent: true }, { token: 'bbbbbbbb01', sent: false, reason: 'dealer_full' }] });
    wrap(<NetworkGaragePanel cards={cards} userId="u1" />);
    click(await screen.findByRole('button', { name: 'Start a request' }).then(b => b.textContent ?? ''));
    expect(screen.queryByLabelText(/2020 Synthetic Van/)).toBeNull();
    fireEvent.click(screen.getByLabelText(/2025 Synthetic Sedan/)); fireEvent.click(screen.getByLabelText(/2023 Synthetic Coupe/));
    fireEvent.change(screen.getByLabelText('Money down'), { target: { value: '2000' } });
    expect(screen.queryByText(/your example rate/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Example rate/), { target: { value: '5' } });
    expect(screen.getAllByText(/Your own estimate, not an offer or an approval/)).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Send my request' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText(/without my name, email or phone/));
    click('Send my request');
    await waitFor(() => expect(f.networkSend).toHaveBeenCalledTimes(1));
    const sent = f.networkSend.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(sent.data['tokens']).toEqual(['aaaaaaaa01', 'bbbbbbbb01']); expect(sent.data['confirm']).toBe(true);
    expect(JSON.stringify(sent)).not.toMatch(/PRIVATE NOTE|email|phone|name|credit|u1/i);
    expect(await screen.findByText(/reached its request limit for this month/)).toBeTruthy();
    expect(screen.getByText(/Sent to its dealership/)).toBeTruthy();
  });
  it('compares offers by total cost and shares contact only with the one the shopper ticks and chooses', async () => {
    f.networkRequests.mockResolvedValue({ ready: true, requests: [{ id: 'r1', status: 'open', financing: 'dealer', term: 60, down: 2000, budget_payment: 450, created_at: '2026-12-20T00:00:00Z', rows: [
      { id: 'rd1', dealer: 'Synthetic Motors', title: '2025 Synthetic Sedan', stock: 'SYN-1', token: 'aaaaaaaa01', status: 'offered', offer: offer({}) },
      { id: 'rd2', dealer: 'Example Auto', title: '2023 Synthetic Coupe', stock: 'SYN-2', token: 'bbbbbbbb01', status: 'offered', offer: offer({ id: '00000000-0000-4000-8000-0000000000a2', title: '2023 Synthetic Coupe', funding: 'credit_union', apr: null, term: null, otd: 22800, price: 21000, fees: 500, tax: 1300 }) },
      { id: 'rd3', dealer: 'Third Store', title: '2022 Synthetic Wagon', stock: null, token: 'dddddddd01', status: 'sent', offer: null }] }] });
    f.networkSelect.mockResolvedValue({ ok: true });
    wrap(<NetworkGaragePanel cards={cards} userId="u1" />);
    const choose = await screen.findAllByRole('button', { name: /^Choose / });
    expect(choose.map(b => b.textContent)).toEqual(['Choose Example Auto', 'Choose Synthetic Motors']);
    expect(screen.getByText(/before any interest from your own lender/)).toBeTruthy();
    expect(screen.getByText('Above your monthly budget.')).toBeTruthy();
    expect(screen.getByText(/Waiting to hear from: Third Store/)).toBeTruthy();
    expect(choose.every(b => (b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(screen.getByLabelText(/Share my name and email with Synthetic Motors/));
    expect((screen.getByRole('button', { name: 'Choose Example Auto' }) as HTMLButtonElement).disabled).toBe(true);
    click('Choose Synthetic Motors');
    await waitFor(() => expect(f.networkSelect).toHaveBeenCalledWith({ data: { offer: '00000000-0000-4000-8000-0000000000a1', share: true } }));
  });
});

describe('dealership Marketplace page', () => {
  it('says it is not open and offers no controls while the network is not released', async () => {
    f.networkDealer.mockResolvedValue({ ready: false, dealer: null, inbox: [] });
    wrap(<DealerNetwork dealershipId="d1" />);
    expect(await screen.findByText('The DealerIQ Marketplace is not open yet.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('shows the free plan limit, hides shopper identity until chosen, and sends an itemized answer', async () => {
    const row = { created_at: '2026-12-20T00:00:00Z', vin: 'SYNTHETICVIN00001', financing: 'dealer', timing: 'this_month', term: 60, down: 2000, budget_payment: 450, trade: null, offers: [] };
    f.networkDealer.mockResolvedValue({ ready: true, dealer: { status: 'active', consent_at: '2026-12-01', accepts_requests: true, outside_financing: 'yes', methods: ['cash'], cu_friendly: true, alt_financing: false, plan: 'free', cap: 10, used: 3, listed: 42 },
      inbox: [{ ...row, id: '00000000-0000-4000-8000-0000000000b1', title: '2025 Synthetic Sedan', stock: 'SYN-1', status: 'sent', contact: null }, { ...row, id: '00000000-0000-4000-8000-0000000000b2', title: '2024 Synthetic Truck', stock: 'SYN-2', status: 'selected', contact: { name: 'Synthetic Shopper', email: 'shopper@example.test' } }] });
    f.networkRespond.mockResolvedValue({ ok: true });
    wrap(<DealerNetwork dealershipId="d1" />);
    expect(await screen.findByText(/3 of 10 shopper requests received this month · 7 remaining/)).toBeTruthy();
    const open = within(screen.getByRole('article', { name: 'Request for 2025 Synthetic Sedan' })), chosen = within(screen.getByRole('article', { name: 'Request for 2024 Synthetic Truck' }));
    expect(open.getByText(/not shared unless they choose your offer/)).toBeTruthy(); expect(open.queryByText(/example\.test/)).toBeNull();
    expect(chosen.getByText(/shopper@example\.test/)).toBeTruthy(); expect(chosen.queryByRole('button')).toBeNull();
    open.getByRole('button', { name: 'Send offer' }).click();
    expect(await open.findByRole('alert')).toBeTruthy(); expect(f.networkRespond).not.toHaveBeenCalled();
    const type = (label: string, value: string) => fireEvent.change(open.getByLabelText(label), { target: { value } });
    type('Selling price', '24000'); type('Fees', '600'); type('Taxes', '1500'); type('APR %', '6.9'); type('Good through', '2099-01-01');
    expect(open.getByRole('status').textContent).toMatch(/Out-the-door total \$26,100/);
    fireEvent.click(open.getByRole('button', { name: 'Send offer' }));
    await waitFor(() => expect(f.networkRespond).toHaveBeenCalledTimes(1));
    expect(f.networkRespond.mock.calls[0]?.[0]).toMatchObject({ data: { id: '00000000-0000-4000-8000-0000000000b1', action: 'offer', answer: { price: 24000, fees: 600, tax: 1500, funding: 'dealer', apr: 6.9, term: 60, down: 2000 } } });
  });
});

describe('network page and approval queue', () => {
  const bridge = { ref: 'a'.repeat(20), v: 'aaaaaaaa01', listing: null, back: null };
  it('says the network is not open and takes no enrollment while not released', async () => {
    f.networkLanding.mockResolvedValue({ ready: false, org: null, car: null });
    wrap(<NetworkJoin bridge={bridge} />);
    expect(await screen.findByText(/The DealerIQ network is not open yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask to join' })).toBeNull(); expect(f.networkAttribute).not.toHaveBeenCalled(); expect(f.networkMyOrgs).not.toHaveBeenCalled();
  });
  it('a marketplace visitor signs in the existing way, is attributed on the server and saves the exact car to My Garage', async () => {
    f.networkLanding.mockResolvedValue({ ready: true, org: { kind: 'lender', name: 'Synthetic Credit Union', apply_url: 'https://apply.synthetic-cu.example/auto' }, car: { token: 'aaaaaaaa01', title: '2025 Synthetic Sedan', dealer: 'Synthetic Motors' } });
    f.networkMyOrgs.mockResolvedValue({ ready: true, orgs: [] }); f.networkAttribute.mockResolvedValue({ ok: true }); vi.mocked(garageSave).mockResolvedValue({ id: 'g1', created: true } as never);
    shopper.verified = false; shopper.user = null;
    const first = wrap(<NetworkJoin bridge={bridge} />);
    expect(await screen.findByText('Welcome from Synthetic Credit Union')).toBeTruthy();
    expect(screen.getAllByText('Email code step').length).toBeGreaterThan(0); expect(f.networkAttribute).not.toHaveBeenCalled(); expect(screen.queryByRole('button', { name: 'Save to My Garage' })).toBeNull();
    const apply = screen.getByRole('link', { name: 'Apply directly with Synthetic Credit Union' });
    expect(apply.getAttribute('href')).toBe('https://apply.synthetic-cu.example/auto'); expect(apply.getAttribute('rel')).toBe('noopener noreferrer');
    first.unmount();
    shopper.verified = true; shopper.user = { id: 'u1' };
    wrap(<NetworkJoin bridge={bridge} />);
    click(await screen.findByRole('button', { name: 'Save to My Garage' }).then(() => 'Save to My Garage'));
    await waitFor(() => expect(garageSave).toHaveBeenCalledWith({ data: { token: 'aaaaaaaa01' } }));
    expect(f.networkAttribute).toHaveBeenCalledWith({ data: { ref: bridge.ref } });
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Open My Garage' })).toHaveLength(2));
  });
  it('denies an unmapped, sold or unauthorized listing and a dead invitation link', async () => {
    f.networkLanding.mockResolvedValue({ ready: true, org: null, car: null }); f.networkMyOrgs.mockResolvedValue({ ready: true, orgs: [] });
    wrap(<NetworkJoin bridge={{ ref: 'a'.repeat(20), v: null, listing: 'mkt-listing-9999', back: null }} />);
    expect(await screen.findByText(/This vehicle is not available through DealerIQ/)).toBeTruthy();
    expect(screen.getByText(/This invitation link is no longer active/)).toBeTruthy(); expect(f.networkAttribute).not.toHaveBeenCalled();
  });
  it('an employer under 10 employees cannot enroll; partner totals stay withheld while small', async () => {
    f.networkLanding.mockResolvedValue({ ready: true, org: null, car: null });
    f.networkMyOrgs.mockResolvedValue({ ready: true, orgs: [{ id: 'o1', kind: 'employer', name: 'Synthetic Employer', status: 'approved', code: 'b'.repeat(20), signups: null, requests: null }] });
    wrap(<NetworkJoin bridge={{ ref: null, v: null, listing: null, back: null }} />);
    expect(await screen.findByText(/People who joined through your link: Fewer than 5/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Organization name'), { target: { value: 'Tiny Co' } }); fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'A Person' } }); fireEvent.change(screen.getByLabelText('Your role'), { target: { value: 'Owner' } });
    fireEvent.click(screen.getByLabelText(/I am authorized to enroll/)); click('Ask to join');
    expect((await screen.findByRole('alert')).textContent).toMatch(/10 or more employees/); expect(f.networkEnroll).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Number of employees'), { target: { value: '20+' } }); f.networkEnroll.mockResolvedValue({ ok: true }); click('Ask to join');
    await waitFor(() => expect(f.networkEnroll).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: 'employer', sizeBand: '20+', attest: true }) }));
    expect(await screen.findByText(/waiting for review. No email was sent/)).toBeTruthy();
  });
  it('the approval queue is closed while not released and approves only on an administrator\'s click', async () => {
    f.networkQueue.mockResolvedValueOnce({ ready: false, orgs: [] });
    const a = wrap(<NetworkApprovalQueue />);
    expect(await screen.findByText(/nothing is approved from a link or a website address/)).toBeTruthy(); a.unmount();
    f.networkQueue.mockResolvedValue({ ready: true, orgs: [{ id: '00000000-0000-4000-8000-0000000000c1', kind: 'employer', name: 'Synthetic Employer', status: 'pending', contact_name: 'A Person', contact_role: 'HR', contact_email: 'hr@example.test', size_band: '20+', apply_url: null }] });
    f.networkReview.mockResolvedValue({ status: 'approved' });
    wrap(<NetworkApprovalQueue />);
    await screen.findByText(/Employer, 20\+ employees/); expect(f.networkReview).not.toHaveBeenCalled();
    click('Approve');
    await waitFor(() => expect(f.networkReview).toHaveBeenCalledWith({ data: { id: '00000000-0000-4000-8000-0000000000c1', decision: 'approve' } }));
  });
});
