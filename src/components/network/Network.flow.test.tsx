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
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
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
/** The QR image is the real generated code: its bytes are decoded back to the address it carries. */
const decodeQr = (src: string) => { const png = PNG.sync.read(Buffer.from(src.split(',')[1] ?? '', 'base64')); return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null; };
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

describe('network page: employer enrollment only', () => {
  const none = { ref: null, v: null, listing: null, back: null }, code = 'b'.repeat(20);
  const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  it('says the network is not open and takes no enrollment while not released', async () => {
    f.networkLanding.mockResolvedValue({ ready: false, enrollment: false, org: null, car: null });
    wrap(<NetworkJoin bridge={{ ...none, ref: 'a'.repeat(20), v: 'aaaaaaaa01' }} />);
    expect(await screen.findByText(/The DealerIQ network is not open yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask to join' })).toBeNull(); expect(f.networkAttribute).not.toHaveBeenCalled(); expect(f.networkMyOrgs).not.toHaveBeenCalled();
  });
  it('asks an unverified visitor to verify first and offers no form', async () => {
    f.networkLanding.mockResolvedValue({ ready: false, enrollment: true, org: null, car: null }); shopper.verified = false; shopper.user = null;
    wrap(<NetworkJoin bridge={none} />);
    expect(await screen.findByText('Email code step')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask to join' })).toBeNull(); expect(f.networkMyOrgs).not.toHaveBeenCalled();
  });
  it('takes the minimum: company, an exact headcount of 10 or more and authorization; name and role stay blank; no lender, offer or dealer wording', async () => {
    f.networkLanding.mockResolvedValue({ ready: false, enrollment: true, org: null, car: null }); f.networkMyOrgs.mockResolvedValue({ ready: true, orgs: [] }); f.networkEnroll.mockResolvedValue({ ok: true });
    const { container } = wrap(<NetworkJoin bridge={none} />);
    await screen.findByRole('button', { name: 'Ask to join' });
    expect(screen.queryByLabelText('Organization type')).toBeNull(); expect(screen.queryByText('Dealerships')).toBeNull();
    expect(container.textContent).not.toMatch(/lender|credit union|out-the-door|best offer|guarantee/i);
    expect(container.textContent).toMatch(/not a promise of discounts, financing approval or dealer offers/);
    expect(container.querySelector('input[type=password], input[name*=ssn i], input[type=file]')).toBeNull();
    fill('Company name', 'Synthetic Employer'); fireEvent.click(screen.getByLabelText(/I am authorized to ask/));
    for (const [typed, message] of [['', /exact number/], ['20+', /exact number/], ['about 50', /exact number/], ['9', /10 or more employees/]] as const) {
      fill('Number of employees', typed); click('Ask to join');
      expect((await screen.findByRole('alert')).textContent).toMatch(message);
    }
    expect(f.networkEnroll).not.toHaveBeenCalled();
    fill('Number of employees', '137'); fireEvent.click(screen.getByLabelText(/I am authorized to ask/)); click('Ask to join');
    expect((await screen.findByRole('alert')).textContent).toMatch(/confirm you are authorized/); expect(f.networkEnroll).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/I am authorized to ask/)); click('Ask to join');
    await waitFor(() => expect(f.networkEnroll).toHaveBeenCalledWith({ data: { kind: 'employer', name: 'Synthetic Employer', employees: 137, contactName: '', contactRole: '', applyUrl: '', attest: true } }));
    expect(await screen.findByText(/pending DealerIQ approval. No email was sent/)).toBeTruthy();
  });
  it('shows pending with no link, and approved with a copyable link and a printable working QR code; small totals stay withheld', async () => {
    f.networkLanding.mockResolvedValue({ ready: false, enrollment: true, org: null, car: null });
    f.networkMyOrgs.mockResolvedValue({ ready: true, orgs: [{ id: 'o1', kind: 'employer', name: 'Waiting Co', status: 'pending', employee_count: 40, code: null, signups: null, requests: null }, { id: 'o2', kind: 'employer', name: 'Synthetic Employer', status: 'approved', employee_count: 137, code, signups: null, requests: null }] });
    const writeText = vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    wrap(<NetworkJoin bridge={none} />);
    expect(await screen.findByText('Pending approval')).toBeTruthy(); expect(screen.getByText(/no link to share until it is approved/)).toBeTruthy();
    const link = await screen.findByTestId('network-share-link');
    expect(screen.getAllByTestId('network-share-link')).toHaveLength(1);
    await waitFor(() => expect(link.textContent).toBe(`${window.location.origin}/network?ref=${code}`));
    const img = await screen.findByAltText("QR code for Synthetic Employer's DealerIQ link") as HTMLImageElement;
    expect(decodeQr(img.src)).toBe(link.textContent);
    click('Copy link'); await waitFor(() => expect(writeText).toHaveBeenCalledWith(link.textContent));
    expect(screen.getByRole('button', { name: 'Print QR code' })).toBeTruthy();
    expect(screen.getByText(/chose to use your link: Fewer than 5\./)).toBeTruthy();
  });
  it('counts an employee only after they verify and choose to use the link; a dead or locked link counts nothing', async () => {
    const bridge = { ...none, ref: code };
    f.networkLanding.mockResolvedValue({ ready: false, enrollment: true, org: { kind: 'employer', name: 'Synthetic Employer', apply_url: null }, car: null }); f.networkAttribute.mockResolvedValue({ ok: true });
    shopper.verified = false; shopper.user = null;
    const first = wrap(<NetworkJoin bridge={bridge} />);
    expect(await screen.findByText('Welcome from Synthetic Employer')).toBeTruthy(); expect(screen.getByText('Email code step')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Use my/ })).toBeNull(); expect(screen.queryByRole('button', { name: 'Ask to join' })).toBeNull(); first.unmount();
    shopper.verified = true; shopper.user = { id: 'u1' };
    const second = wrap(<NetworkJoin bridge={bridge} />);
    await screen.findByRole('button', { name: 'Use my Synthetic Employer benefit' }); expect(f.networkAttribute).not.toHaveBeenCalled();
    click('Use my Synthetic Employer benefit');
    expect(await screen.findByText(/sees one more in its total, never your name/)).toBeTruthy(); expect(f.networkAttribute).toHaveBeenCalledWith({ data: { ref: code } }); second.unmount();
    vi.clearAllMocks(); f.networkLanding.mockResolvedValue({ ready: false, enrollment: true, org: null, car: null }); f.networkMyOrgs.mockResolvedValue({ ready: true, orgs: [] });
    wrap(<NetworkJoin bridge={{ ...bridge, v: 'aaaaaaaa01' }} />);
    expect(await screen.findByText(/This invitation link is no longer active/)).toBeTruthy(); expect(screen.queryByRole('button', { name: /Use my/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save to My Garage' })).toBeNull(); expect(f.networkAttribute).not.toHaveBeenCalled();
  });
  it('with the whole network released, a marketplace visitor still saves the exact car and sees a lender\'s own link', async () => {
    f.networkLanding.mockResolvedValue({ ready: true, enrollment: true, org: { kind: 'lender', name: 'Synthetic Credit Union', apply_url: 'https://apply.synthetic-cu.example/auto' }, car: { token: 'aaaaaaaa01', title: '2025 Synthetic Sedan', dealer: 'Synthetic Motors' } });
    vi.mocked(garageSave).mockResolvedValue({ id: 'g1', created: true } as never);
    wrap(<NetworkJoin bridge={{ ...none, ref: 'a'.repeat(20), v: 'aaaaaaaa01' }} />);
    const apply = await screen.findByRole('link', { name: 'Apply directly with Synthetic Credit Union' });
    expect(apply.getAttribute('href')).toBe('https://apply.synthetic-cu.example/auto'); expect(apply.getAttribute('rel')).toBe('noopener noreferrer');
    click('Save to My Garage');
    await waitFor(() => expect(garageSave).toHaveBeenCalledWith({ data: { token: 'aaaaaaaa01' } })); expect(f.networkAttribute).not.toHaveBeenCalled();
  });
});

describe('Corporate Console network enrollments', () => {
  const totals = { pending: 0, approved: 0, reach: 0, attributed: 0 };
  it('is closed while not released; with no data every number reads zero, never a sample', async () => {
    f.networkQueue.mockResolvedValueOnce({ ready: false, totals, orgs: [] });
    const a = wrap(<NetworkApprovalQueue />);
    expect(await screen.findByText(/nothing is approved from a link or a website address/)).toBeTruthy(); a.unmount();
    f.networkQueue.mockResolvedValue({ ready: true, totals, orgs: [] });
    wrap(<NetworkApprovalQueue />);
    expect(await screen.findByText('No enrollments yet.')).toBeTruthy();
    for (const label of ['Employer applications pending', 'Approved companies', 'Reported employee reach', 'Verified shoppers through employer links']) expect(screen.getByText(label).parentElement?.querySelector('dd')?.textContent).toBe('0');
  });
  it('shows the four numbers and each company\'s row, a link only for approved companies, and decides only on an administrator\'s click', async () => {
    const row = { kind: 'employer', contact_name: null, contact_role: null, apply_url: null, created_at: '2026-12-20T15:00:00Z' };
    f.networkQueue.mockResolvedValue({ ready: true, totals: { pending: 1, approved: 1, reach: 1370, attributed: 6 }, orgs: [
      { ...row, id: '00000000-0000-4000-8000-0000000000c1', name: 'Waiting Co', status: 'pending', contact_email: 'someone@gmail.com', employee_count: 40, code: null, attributed: 0, same_name: 0 },
      { ...row, id: '00000000-0000-4000-8000-0000000000c2', name: 'Synthetic Employer', status: 'approved', contact_email: 'hr@example.test', employee_count: 1370, code: 'c'.repeat(20), attributed: 6, same_name: 0 }] });
    f.networkReview.mockResolvedValue({ status: 'approved' });
    wrap(<NetworkApprovalQueue />);
    const card = (label: string) => screen.getByText(label).parentElement?.querySelector('dd')?.textContent;
    await screen.findByText('Waiting Co');
    expect([card('Employer applications pending'), card('Approved companies'), card('Reported employee reach'), card('Verified shoppers through employer links')]).toEqual(['1', '1', '1,370', '6']);
    const waiting = within(screen.getByText('Waiting Co').closest('tr')!), ok = within(screen.getByText('Synthetic Employer').closest('tr')!);
    expect(waiting.getByText('Only after approval')).toBeTruthy(); expect(waiting.queryByTestId('network-share-link')).toBeNull(); expect(waiting.getByText(/Personal email address/)).toBeTruthy(); expect(waiting.getByText('Dec 20, 2026')).toBeTruthy();
    await waitFor(() => expect(ok.getByTestId('network-share-link').textContent).toBe(`${window.location.origin}/network?ref=${'c'.repeat(20)}`));
    expect(ok.getByText('1,370')).toBeTruthy(); expect(ok.getByRole('button', { name: 'Revoke' })).toBeTruthy(); expect(f.networkReview).not.toHaveBeenCalled();
    fireEvent.click(waiting.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(f.networkReview).toHaveBeenCalledWith({ data: { id: '00000000-0000-4000-8000-0000000000c1', decision: 'approve' } }));
    fireEvent.click(ok.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(f.networkReview).toHaveBeenCalledWith({ data: { id: '00000000-0000-4000-8000-0000000000c2', decision: 'revoke' } }));
  });
});
