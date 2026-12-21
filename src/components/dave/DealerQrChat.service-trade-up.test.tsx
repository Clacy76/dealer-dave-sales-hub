import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fn = vi.hoisted(() => ({ qrChatStart: vi.fn(), qrChatResume: vi.fn(), qrChatInventory: vi.fn(), qrChatTurn: vi.fn(), qrChatSubmit: vi.fn(), qrChatPhoto: vi.fn() }));
vi.mock('@/lib/dave/qr.functions', () => fn);
vi.mock('@/lib/dave/trade-up.functions', () => ({ tradeUpOptions: vi.fn(), tradeUpConfirm: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('./ShoppingPanel', () => ({ ShoppingPanel: () => null }));
vi.mock('./ShoppingVehiclePhoto', () => ({ ShoppingVehiclePhoto: () => null }));
vi.mock('./RichardsonShowroom', () => ({ RichardsonHeader: () => null, RichardsonWelcome: () => null }));
vi.mock('@/components/garage/Garage', () => ({ GarageButton: () => null, SaveToGarageButton: () => null }));
vi.mock('@/components/BrandLogo', () => ({ BrandLogo: () => null }));
vi.mock('@/components/legal/PolicyLinks', () => ({ PolicyLinks: () => null }));
vi.mock('@/components/assistant/useDictation', () => ({ useDictation: () => ({ supported: false, listening: false, starting: false, interim: '', error: '', start: vi.fn(), cancel: vi.fn() }) }));
vi.mock('./useDaveSpeaker', () => ({ useDaveSpeaker: () => ({ speaking: false, speak: vi.fn(), stop: vi.fn(), unlock: vi.fn() }) }));
import { DealerQrChat } from './DealerQrChat';

const base = { dealer: 'Synthetic Motors', logo: null, sign: 's', campaign: '', placement: '', journey: 'general', test: true, serviceTrade: false, greeting: '', tradeScript: '', maxAgeHours: 48, feedSuccess: null };
const token = 'b'.repeat(32), PANEL = /Keep my car or upgrade\?/;
beforeEach(() => {
  for (const f of Object.values(fn)) f.mockReset();
  fn.qrChatResume.mockResolvedValue(null);
  fn.qrChatInventory.mockResolvedValue({ vehicles: [], total: 0, page: 0, test: true, freshnessHours: 48, feedSuccess: null });
  Element.prototype.scrollTo = vi.fn(); window.scrollTo = vi.fn();
});
afterEach(cleanup);
async function open(context: typeof base) {
  fn.qrChatStart.mockResolvedValue({ secret: 'c'.repeat(64), context, messages: [{ role: 'dave', body: 'Welcome.' }] });
  render(<DealerQrChat autoStart token={token} context={context} />);
  await waitFor(() => expect(screen.getByText(/Welcome\./)).toBeTruthy());
}
describe('service trade-up panel scope', () => {
  it('is absent on a general (non-service) sign, which keeps its usual follow-up form', async () => {
    await open(base);
    expect(screen.queryByText(PANEL)).toBeNull();
    expect(screen.queryByText('Optional service trade-up')).toBeNull();
    expect(document.querySelector('input[name="consent"]')).not.toBeNull();
  });
  it('is absent on a service sign whose store has not switched service trade-up on', async () => {
    await open({ ...base, journey: 'service' });
    expect(screen.queryByText(PANEL)).toBeNull();
  });
  it('appears on an approved service sign, collapsed and opt-in', async () => {
    await open({ ...base, journey: 'service', serviceTrade: true });
    expect(screen.getByText(PANEL)).toBeTruthy();
    expect((screen.getByLabelText('Yes, show me a keep vs upgrade comparison') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText('Optional service trade-up')).toBeTruthy();
  });
});
