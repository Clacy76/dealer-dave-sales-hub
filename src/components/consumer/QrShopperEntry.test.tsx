import { fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QrShopperEntry } from './QrShopperEntry';

const mocks = vi.hoisted(() => ({ verifyOtp: vi.fn(), signInWithOtp: vi.fn(), user: null as unknown, identity: { data: { id: 'shopper', email: 'private@example.test', ready: false }, isPending: false, error: null } }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: mocks.user === null ? { id: 'shopper', user_metadata: { full_name: 'Shopper' } } : mocks.user === false ? null : mocks.user, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { verifyOtp: mocks.verifyOtp, signInWithOtp: mocks.signInWithOtp } } }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => mocks.identity }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a> }));
vi.mock('@/lib/consumer/qr-entry.functions', () => ({ qrShopperIdentity: vi.fn() }));
vi.mock('@/components/BrandLogo', () => ({ BrandLogo: () => null }));
vi.mock('./TakeDaveBar', () => ({ TakeDaveBar: () => null }));
vi.mock('./ChatDeliveryChoice', () => ({ ChatDeliveryChoice: () => null }));
vi.mock('@/components/legal/PolicyLinks', () => ({ PolicyLinks: () => null }));
afterEach(() => { cleanup(); mocks.identity.data.ready = false; mocks.user = null; });
const entry = { kind: 'vehicle' as const, token: '478afec8180147ba' };

describe('QR welcome admission and public photo boundaries', () => {
  it('admits a verified ready shopper after adding a name without sending another email', async () => {
    mocks.user = { id: 'shopper', user_metadata: {} };
    mocks.identity.data.ready = true;
    mocks.signInWithOtp.mockClear();
    render(<QrShopperEntry entry={entry} dealer="Clay Cooley" vehicle="2023 Cadillac XT5"><div data-testid="chat">Private chat</div></QrShopperEntry>);
    expect(screen.queryByTestId('chat')).toBeNull();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Test Shopper' } });
    expect(await screen.findByTestId('chat')).toBeTruthy();
    expect(mocks.signInWithOtp).not.toHaveBeenCalled();
  });
  it('keeps verified setup-pending shoppers out of chat without displaying their email', () => {
    render(<QrShopperEntry entry={entry} dealer="Hi Line Motors" vehicle="2018 Mercedes-Benz E 400 RWD Cabriolet"><div data-testid="chat">Private chat</div></QrShopperEntry>);
    expect(screen.queryByTestId('chat')).toBeNull();
    expect(screen.queryByText('private@example.test')).toBeNull();
  });
  it('uses only the supplied public photo and never replaces a failed photo', () => {
    render(<QrShopperEntry entry={entry} dealer="Hi Line Motors" vehicle="2019 Chevrolet Silverado 1500 RST" photo="https://example.test/authorized-photo"><div /></QrShopperEntry>);
    const image = screen.getByRole('img');
    expect(image.getAttribute('src')).toBe('https://example.test/authorized-photo');
    fireEvent.error(image);
    expect(screen.queryByRole('img')).toBeNull();
  });
  it('does not invent a car or photo for a general showroom', () => {
    render(<QrShopperEntry entry={{ kind: 'sign', token: '8024f169ea109987e14907f0eb65a5a2' }} dealer="Hi Line Motors" vehicle="Showroom"><div /></QrShopperEntry>);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByLabelText('Your scanned vehicle')).toBeNull();
  });
  it('offers only the fixed dealer website as return, never a URL-supplied one, while chat stays gated', () => {
    render(<QrShopperEntry entry={{ kind: 'sign', token: '8024f169ea109987e14907f0eb65a5a2', source: 'website' }} dealer="Hi Line Motors" vehicle="Showroom" returnSite={{ label: 'Hi Line Motors', url: 'https://www.hilinemotorsinc.com' }}><div data-testid="chat" /></QrShopperEntry>);
    expect(screen.getByText('Back to Hi Line Motors website').closest('a')?.getAttribute('href')).toBe('https://www.hilinemotorsinc.com');
    expect(screen.queryByTestId('chat')).toBeNull();
  });
});

describe('in-window code verification', () => {
  const site = { label: 'Hi Line Motors', url: 'https://www.hilinemotorsinc.com' };
  const start = () => { mocks.user = false as never; render(<QrShopperEntry entry={{ kind: 'sign', token: '8024f169ea109987e14907f0eb65a5a2', source: 'website' }} dealer="Hi Line Motors" vehicle="Showroom" returnSite={site}><div data-testid="chat" /></QrShopperEntry>); };
  afterEach(() => { mocks.user = null; mocks.verifyOtp.mockReset(); mocks.signInWithOtp.mockReset(); });
  async function sendCode() {
    mocks.signInWithOtp.mockResolvedValue({ error: null });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pat' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pat@example.test' } });
    fireEvent.change(screen.getByLabelText('Contact phone', {exact:true}), {target:{value:'2145550123'}});
    fireEvent.click(screen.getByRole('checkbox', {name:/I agree to share/}));
    fireEvent.click(screen.getByRole('button', { name: /Email me a code/ }));
    return screen.findByLabelText('Verification code');
  }
  it('verifies the typed code in this same window, with no new tab', async () => {
    start(); const input = await sendCode();
    mocks.verifyOtp.mockResolvedValue({ error: null });
    fireEvent.change(input, { target: { value: '123 456' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify and start/ }));
    await waitFor(() => expect(mocks.verifyOtp).toHaveBeenCalledWith({ email: 'pat@example.test', token: '123456', type: 'email' }));
    expect(screen.getByText(/inside the Hi Line Motors website/)).toBeTruthy();
  });
  it('shows a recoverable error for a wrong code and lets the shopper request a new one', async () => {
    start(); const input = await sendCode();
    mocks.verifyOtp.mockResolvedValue({ error: { message: 'invalid' } });
    fireEvent.change(input, { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify and start/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/incorrect or expired/);
    expect(screen.queryByTestId('chat')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    expect(screen.getByRole('button', { name: /Email me a code/ })).toBeTruthy();
  });
  it('rejects non-numeric codes without calling auth', async () => {
    start(); const input = await sendCode();
    fireEvent.change(input, { target: { value: 'abcdef' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify and start/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/numeric code/);
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });
});
