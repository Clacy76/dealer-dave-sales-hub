import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardShopperGate } from './CardShopperGate';

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string; email: string; email_confirmed_at?: string; is_anonymous?: boolean; user_metadata?: Record<string, unknown> },
  identity: { data: null as null | { ready: true; name: string; phone: string }, isPending: false, error: null as Error | null },
  verifyOtp: vi.fn(),
  signInWithOtp: vi.fn(),
  start: vi.fn(),
  check: vi.fn(),
  invalidate: vi.fn(),
  startFn: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: mocks.user, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { verifyOtp: mocks.verifyOtp, signInWithOtp: mocks.signInWithOtp } } }));
vi.mock('@/lib/cards/shopper.functions', () => ({ cardShopperStart: mocks.startFn, cardShopperStatus: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn === mocks.startFn ? mocks.start : mocks.check }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => mocks.identity,
  useQueryClient: () => ({ invalidateQueries: mocks.invalidate }),
}));

const props = { token: 'fixturecard', dealer: 'Exact Dealer', salesperson: 'Verified Rep', lang: 'en' as const };
const verifiedUser = { id: 'shopper-a', email: 'pat@example.test', email_confirmed_at: '2026-12-03', is_anonymous: false };

beforeEach(() => {
  mocks.user = null;
  mocks.identity = { data: null, isPending: false, error: null };
  mocks.start.mockResolvedValue({ ready: true, name: 'Pat', phone: '+12145550123' });
  mocks.signInWithOtp.mockResolvedValue({ error: null });
  mocks.verifyOtp.mockImplementation(async () => { mocks.user = verifiedUser; return { error: null, data: { user: verifiedUser } }; });
  mocks.invalidate.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderGate(onReady = vi.fn()) {
  render(<CardShopperGate {...props} onReady={onReady}><div data-testid="card-chat">Verified chat</div></CardShopperGate>);
  return onReady;
}
function enterContact() {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pat' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pat@example.test' } });
  fireEvent.change(screen.getByLabelText('Contact phone', { exact: true }), { target: { value: '(214) 555-0123' } });
  fireEvent.click(screen.getByRole('checkbox'));
}

describe('dealership salesperson card customer verification', () => {
  it('does not mount chat for a returning visitor without verified intake', () => {
    renderGate();
    expect(screen.queryByTestId('card-chat')).toBeNull();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('returns an already verified customer to the same card chat', async () => {
    mocks.user = verifiedUser;
    mocks.identity.data = { ready: true, name: 'Pat', phone: '+12145550123' };
    const onReady = renderGate();
    expect(screen.getByTestId('card-chat')).toBeTruthy();
    await waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(mocks.signInWithOtp).not.toHaveBeenCalled();
  });

  it('requires the typed email code and consented normalized phone before starting chat', async () => {
    const onReady = renderGate();
    enterContact();
    fireEvent.click(screen.getByRole('button', { name: /Email me a code/ }));
    const input = await screen.findByLabelText('Verification code');
    expect(mocks.signInWithOtp).toHaveBeenCalledWith({ email: 'pat@example.test', options: expect.objectContaining({ emailRedirectTo: `${window.location.origin}/card/fixturecard` }) });
    expect(mocks.start).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '123 456' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify and start/ }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith({ data: { token: 'fixturecard', contact: { name: 'Pat', phone: '+12145550123', consent: true } } }));
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ email: 'pat@example.test', token: '123456', type: 'email' });
    await screen.findByTestId('card-chat');
    await waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it('does not start chat or intake when the code is rejected', async () => {
    renderGate();
    enterContact();
    fireEvent.click(screen.getByRole('button', { name: /Email me a code/ }));
    const input = await screen.findByLabelText('Verification code');
    mocks.verifyOtp.mockResolvedValue({ error: { message: 'invalid' } });
    fireEvent.change(input, { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify and start/ }));
    await screen.findByRole('alert');
    expect(mocks.start).not.toHaveBeenCalled();
    expect(screen.queryByTestId('card-chat')).toBeNull();
  });

  it('lets a verified account finish contact consent without another code', async () => {
    mocks.user = verifiedUser;
    renderGate();
    enterContact();
    fireEvent.click(screen.getByRole('button', { name: /Start verified chat/ }));
    await screen.findByTestId('card-chat');
    expect(mocks.signInWithOtp).not.toHaveBeenCalled();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(mocks.start).toHaveBeenCalledOnce();
  });
});
