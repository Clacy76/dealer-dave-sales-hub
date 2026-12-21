import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HILINE_EMBED_SIGN } from '@/lib/dave/website-embed';

const fn = vi.hoisted(() => ({ qrChatStart: vi.fn(), qrChatResume: vi.fn(), qrChatInventory: vi.fn(), qrChatTurn: vi.fn(), qrChatSubmit: vi.fn(), qrChatPhoto: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/dave/qr.functions', () => fn);
vi.mock('@/lib/dave/appraisal.functions', () => ({ appraisalAsk: vi.fn(), appraisalCheck: vi.fn() }));
vi.mock('@/lib/dave/trade-up.functions', () => ({ tradeUpOptions: vi.fn(), tradeUpConfirm: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('sonner', () => ({ toast: { error: fn.toast, success: vi.fn() } }));
vi.mock('./ShoppingPanel', () => ({ ShoppingPanel: () => null }));
vi.mock('./ShoppingVehiclePhoto', () => ({ ShoppingVehiclePhoto: () => null }));
vi.mock('./RichardsonShowroom', () => ({ RichardsonHeader: () => null, RichardsonWelcome: () => null }));
vi.mock('@/components/garage/Garage', () => ({ GarageButton: () => null, SaveToGarageButton: () => null }));
vi.mock('@/components/BrandLogo', () => ({ BrandLogo: () => null }));
vi.mock('@/components/legal/PolicyLinks', () => ({ PolicyLinks: () => null }));
vi.mock('@/components/assistant/useDictation', () => ({ useDictation: () => ({ supported: false, listening: false, starting: false, interim: '', error: '', start: vi.fn(), cancel: vi.fn() }) }));
vi.mock('./useDaveSpeaker', () => ({ useDaveSpeaker: () => ({ speaking: false, speak: vi.fn(), stop: vi.fn(), unlock: vi.fn() }) }));
import { DealerQrChat } from './DealerQrChat';

const context = { dealer: 'Hi Line Motors', logo: null, sign: 's', campaign: '', placement: '', journey: '', test: false, serviceTrade: false, greeting: '', tradeScript: '', maxAgeHours: 48, feedSuccess: null };
const contact = { name: 'Test Shopper', phone: '+12145550100', consent: true as const };
const car = { token: 'a'.repeat(16), vin: '2T2HZMDA0MC000001', title: '2021 Lexus RX 350' };
const secret = 'c'.repeat(64);
const started = { secret, context, messages: [{ role: 'dave', body: 'Welcome to Hi Line Motors.' }] };
const selections = () => fn.qrChatTurn.mock.calls.map(c => (c[0] as { data: { message: string; input: string; secret: string } }).data);
beforeEach(() => {
  for (const f of Object.values(fn)) f.mockReset();
  fn.qrChatResume.mockResolvedValue(null);
  fn.qrChatInventory.mockResolvedValue({ vehicles: [], total: 0, page: 0, test: false, freshnessHours: 48, feedSuccess: null });
  fn.qrChatTurn.mockResolvedValue({ reply: 'Here is the RX 350.', inventory: null });
  Element.prototype.scrollTo = vi.fn(); window.scrollTo = vi.fn();
});
afterEach(cleanup);
const chat = (extra: Record<string, unknown> = {}) => render(<DealerQrChat autoStart websiteContact={contact} token={HILINE_EMBED_SIGN} entry="website" context={context} websiteVehicle={car} {...extra} />);

describe('website-chosen car in the verified Hi Line chat', () => {
  it('starts on the chosen car with the shopper’s agreed contact details', async () => {
    fn.qrChatStart.mockResolvedValue({ ...started, selectedVehicleToken: car.token });
    chat();
    await waitFor(() => expect(fn.qrChatStart).toHaveBeenCalledTimes(1));
    expect(fn.qrChatStart.mock.calls[0]?.[0]).toMatchObject({ data: { token: HILINE_EMBED_SIGN, entry: 'website', guest: false, contact, vehicle: car.token } });
    await screen.findByText(/Welcome to Hi Line Motors\./);
    expect(selections()).toEqual([]);
  });
  it('when the start rule will not pin the car, starts the chat and selects that exact car through the normal selection', async () => {
    fn.qrChatStart.mockRejectedValueOnce(new Error('Vehicle is not currently available')).mockResolvedValueOnce(started);
    chat();
    await waitFor(() => expect(selections()).toHaveLength(1));
    expect(fn.qrChatStart.mock.calls.map(c => (c[0] as { data: { vehicle: string | null } }).data.vehicle)).toEqual([car.token, null]);
    expect(selections()[0]).toMatchObject({ secret, input: 'select', message: `[Vehicle selection: ${car.token}] Let's talk about the 2021 Lexus RX 350.` });
    await screen.findByText(/Here is the RX 350\./);
  });
  it('does not retry or select anything when the start fails for another reason', async () => {
    fn.qrChatStart.mockRejectedValue(new Error('Name, contact phone and affirmative consent required'));
    chat();
    await waitFor(() => expect(fn.toast).toHaveBeenCalled());
    expect(fn.qrChatStart).toHaveBeenCalledTimes(1);
    expect(selections()).toEqual([]);
  });
  it('on return, switches a resumed conversation to the car the shopper just chose', async () => {
    fn.qrChatResume.mockResolvedValue({ ...started, selectedVehicleToken: 'b'.repeat(16) });
    chat({ selectOnResume: true });
    await waitFor(() => expect(selections()).toHaveLength(1));
    expect(selections()[0]).toMatchObject({ secret, input: 'select' });
    expect(fn.qrChatStart).not.toHaveBeenCalled();
  });
  it('on return, keeps the conversation’s saved car when the shopper did not choose one, and never reselects the same car', async () => {
    fn.qrChatResume.mockResolvedValue({ ...started, selectedVehicleToken: 'b'.repeat(16) });
    chat();
    await screen.findByText(/Welcome to Hi Line Motors\./);
    cleanup();
    fn.qrChatResume.mockResolvedValue({ ...started, selectedVehicleToken: car.token });
    chat({ selectOnResume: true });
    await screen.findByText(/Welcome to Hi Line Motors\./);
    expect(selections()).toEqual([]);
    expect(fn.qrChatStart).not.toHaveBeenCalled();
  });
  it('does not select a car in a conversation already handed to the team', async () => {
    fn.qrChatResume.mockResolvedValue({ ...started, queued: true, selectedVehicleToken: null });
    chat({ selectOnResume: true });
    await screen.findByText(/Welcome to Hi Line Motors\./);
    expect(selections()).toEqual([]);
  });
});
