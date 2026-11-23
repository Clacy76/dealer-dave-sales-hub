import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QrShopperEntry } from './QrShopperEntry';

const mocks = vi.hoisted(() => ({ identity: { data: { id: 'shopper', email: 'private@example.test', ready: false }, isPending: false, error: null } }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'shopper', user_metadata: { full_name: 'Shopper' } }, loading: false }) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => mocks.identity }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a> }));
vi.mock('@/lib/consumer/qr-entry.functions', () => ({ qrShopperIdentity: vi.fn() }));
vi.mock('@/components/BrandLogo', () => ({ BrandLogo: () => null }));
vi.mock('./TakeDaveBar', () => ({ TakeDaveBar: () => null }));
vi.mock('./ChatDeliveryChoice', () => ({ ChatDeliveryChoice: () => null }));
vi.mock('@/components/legal/PolicyLinks', () => ({ PolicyLinks: () => null }));
afterEach(cleanup);
const entry = { kind: 'vehicle' as const, token: '478afec8180147ba' };

describe('QR welcome admission and public photo boundaries', () => {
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
