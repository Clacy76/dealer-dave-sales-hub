import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { websiteEmbed, HILINE_EMBED_SIGN } from '@/lib/dave/website-embed';

const m = vi.hoisted(() => ({ user: null as null | { id: string }, loading: false, browse: vi.fn(), entry: [] as Record<string, unknown>[], chat: [] as Record<string, unknown>[], garage: [] as Record<string, unknown>[], verified: false }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: m.user, loading: m.loading }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => m.browse }));
vi.mock('@/lib/dave/website-embed.functions', () => ({ websiteEmbedInventory: vi.fn(), websiteEmbedVehicle: vi.fn() }));
vi.mock('@/components/consumer/QrShopperEntry', () => ({ QrShopperEntry: (p: { children?: ReactNode; websiteChat?: (c: unknown) => ReactNode } & Record<string, unknown>) => { m.entry.push(p); return <div data-testid="verify">{m.verified ? p.websiteChat?.({ name: 'Test Shopper', phone: '+12145550100', consent: true }) : 'verification step'}</div>; } }));
vi.mock('@/components/dave/DealerQrChat', () => ({ DealerQrChat: (p: Record<string, unknown>) => { m.chat.push(p); return <div data-testid="chat">chat</div>; } }));
vi.mock('@/components/garage/Garage', () => ({
  GarageProvider: (p: { children: ReactNode } & Record<string, unknown>) => { m.garage.push(p); return <>{p.children}</>; },
  GarageButton: () => <button type="button">My Garage</button>,
  SaveToGarageButton: ({ title }: { title: string }) => <button type="button">Save {title}</button>,
}));
import { WebsiteStoreChat } from './WebsiteEmbedChat';

const embed = websiteEmbed('hiline')!;
const context = { dealer: 'Hi Line', logo: null, sign: 's', campaign: '', placement: '', journey: '', test: false, serviceTrade: false, greeting: '', tradeScript: '', maxAgeHours: 48, feedSuccess: null };
const rx = { token: 'a'.repeat(16), title: '2021 Lexus RX 350', vin: '2T2HZMDA0MC000001', stock: 'H100', price: 31995, mileage: 40210, seats: 5, body: 'SUV', photo: null, lastSeen: null };
const f150 = { ...rx, token: 'b'.repeat(16), title: '2019 Ford F-150', vin: '1FTEW1EP0KFA00001', stock: 'H200', price: 28500 };
const last = <T,>(a: T[]) => a[a.length - 1] as T;
beforeEach(() => { m.user = null; m.loading = false; m.verified = false; m.entry = []; m.chat = []; m.garage = []; m.browse.mockReset(); m.browse.mockResolvedValue({ vehicles: [rx, f150], featured: null, total: 2, complete: true, liveVerified: false }); window.scrollTo = vi.fn(); });
afterEach(cleanup);

describe('Hi Line website chat: browse first', () => {
  it('opens on the inventory for a signed-out shopper, with no verification form and no chat', async () => {
    render(<WebsiteStoreChat embed={embed} context={context} />);
    expect(await screen.findByRole('heading', { name: 'Browse Hi Line Motors inventory' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: '2021 Lexus RX 350' })).toBeTruthy();
    expect(screen.getByText('$31,995')).toBeTruthy();
    expect(screen.getByText(/2 vehicles/)).toBeTruthy();
    expect(screen.getByText(/confirm availability/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save 2019 Ford F-150' })).toBeTruthy();
    expect(screen.queryByTestId('verify')).toBeNull();
    expect(screen.queryByTestId('chat')).toBeNull();
    expect(m.browse).toHaveBeenCalledWith({ data: { slug: 'hiline', filters: { text: '', body: '', maxPrice: null, sort: 'recommended' }, offset: 0, selected: null } });
  });
  it('carries the chosen car into the store’s verification step in the same window', async () => {
    render(<WebsiteStoreChat embed={embed} context={context} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask D.A.V.E. about the 2019 Ford F-150' }));
    expect(screen.getByTestId('verify').textContent).toBe('verification step');
    expect(last(m.entry)).toMatchObject({ entry: { kind: 'sign', token: HILINE_EMBED_SIGN, source: 'website', selected: f150.token }, dealer: 'Hi Line Motors', vehicle: '2019 Ford F-150' });
    expect(screen.queryByTestId('chat')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to inventory' }));
    expect(screen.queryByTestId('verify')).toBeNull();
    expect(screen.getByRole('heading', { name: '2019 Ford F-150' })).toBeTruthy();
  });
  it('starts the verified chat on the exact chosen car and hands browsing over to the chat', async () => {
    m.verified = true;
    render(<WebsiteStoreChat embed={embed} context={context} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask D.A.V.E. about the 2021 Lexus RX 350' }));
    expect(await screen.findByTestId('chat')).toBeTruthy();
    expect(last(m.chat)).toMatchObject({ autoStart: true, entry: 'website', token: HILINE_EMBED_SIGN, selectOnResume: true, websiteContact: { name: 'Test Shopper', consent: true }, websiteVehicle: { token: rx.token, vin: rx.vin, title: rx.title } });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Back to inventory' })).toBeNull());
  });
  it('lets a shopper open the chat without choosing a car', async () => {
    render(<WebsiteStoreChat embed={embed} context={context} />);
    fireEvent.click(await screen.findByRole('button', { name: /Chat with D\.A\.V\.E\./ }));
    expect(last(m.entry)).toMatchObject({ vehicle: 'Showroom' });
    expect((last(m.entry)['entry'] as Record<string, unknown>)['selected']).toBeUndefined();
  });
  it('returns a signed-in shopper to their conversation without overriding its saved car', async () => {
    m.user = { id: 'shopper' }; m.verified = true;
    render(<WebsiteStoreChat embed={embed} context={context} siteVehicle={{ id: 'v1', token: rx.token, vin: rx.vin, title: rx.title }} />);
    expect(await screen.findByTestId('chat')).toBeTruthy();
    expect(last(m.chat)).toMatchObject({ selectOnResume: false, websiteVehicle: { id: 'v1', token: rx.token } });
    expect(screen.getByRole('heading', { name: 'Browse Hi Line Motors inventory', hidden: true }).closest('.hidden')).toBeTruthy();
  });
  it('features the car from the website page and searches by its VIN when no fresh match exists', async () => {
    m.browse.mockResolvedValue({ vehicles: [f150], featured: rx, total: 1, complete: true, liveVerified: false });
    render(<WebsiteStoreChat embed={embed} context={context} siteVehicle={{ id: 'v1', token: rx.token, vin: rx.vin, title: rx.title }} />);
    expect(await screen.findByText('The car you’re viewing')).toBeTruthy();
    expect(m.browse.mock.calls[0]?.[0]).toMatchObject({ data: { selected: rx.token } });
    cleanup(); m.browse.mockClear();
    render(<WebsiteStoreChat embed={embed} context={context} siteVin="1FTEW1EP0KFA00001" />);
    await waitFor(() => expect(m.browse.mock.calls[0]?.[0]).toMatchObject({ data: { filters: { text: '1FTEW1EP0KFA00001' }, selected: null } }));
  });
  it('keeps My Garage scoped to this store, opens its links outside the frame and asks about a saved car here', async () => {
    render(<WebsiteStoreChat embed={embed} context={context} />);
    await screen.findByRole('heading', { name: '2021 Lexus RX 350' });
    await waitFor(() => expect(last(m.garage)).toMatchObject({ storeToken: rx.token, dealer: 'Hi Line Motors', newTab: true }));
    (last(m.garage)['onAsk'] as (c: unknown) => void)({ token: f150.token, title: f150.title, photo: null, notes: 'ZEBRA SECRET' });
    await waitFor(() => expect(last(m.entry)).toMatchObject({ entry: { selected: f150.token }, vehicle: f150.title }));
    expect(JSON.stringify(m.entry.map(e => e['entry']))).not.toContain('ZEBRA');
  });
  it('says so and offers a retry when inventory cannot load, while chat stays reachable', async () => {
    m.browse.mockResolvedValue(null);
    render(<WebsiteStoreChat embed={embed} context={context} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Inventory is unavailable right now.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Chat with D\.A\.V\.E\./ })).toBeTruthy();
  });
});
