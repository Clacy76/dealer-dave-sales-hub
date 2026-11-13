import { afterEach, describe, expect, it, vi } from 'vitest';

// Exercise the actual handler and input validator without TanStack's RPC transport.
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validate = (input: unknown): unknown => input;
  const builder = {
    inputValidator(fn: typeof validate) { validate = fn; return builder; },
    middleware() { return builder; },
    handler(fn: (args: { data: unknown }) => unknown) { return (args: { data: unknown }) => fn({ data: validate(args.data) }); },
  };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
import { decodeVin } from './shopping.functions';

afterEach(() => { vi.unstubAllGlobals(); });
describe('bounded fixed-host VIN lookup', () => {
  it('uses the fixed NHTSA endpoint and disables redirects', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ Results: [{ Variable: 'Make', Value: 'HONDA' }, { Variable: 'Model', Value: 'Accord' }] })));
    vi.stubGlobal('fetch', fetch);
    const result = await decodeVin({ data: { vin: '1HGCM82633A004352' } });
    expect(result.car?.make).toBe('HONDA'); expect(result.error).toBeNull();
    expect(fetch.mock.calls[0]?.[0]).toBe('https://vpic.nhtsa.dot.gov/api/vehicles/decodevin/1HGCM82633A004352?format=json');
    expect(fetch.mock.calls[0]?.[1].redirect).toBe('manual');
    expect(fetch.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
  });
  it('invalid VIN never reaches the network', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    await expect(async () => decodeVin({ data: { vin: 'http://localhost' } })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([503, 404])('returns an honest fallback for HTTP %s', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })));
    const result = await decodeVin({ data: { vin: '1HGCM82633A004352' } });
    expect(result.car).toBeNull(); expect(result.error).toContain('Enter the vehicle details manually');
  });
  it('does not fabricate fields on timeout', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('Timeout', 'TimeoutError')));
    expect((await decodeVin({ data: { vin: '1HGCM82633A004352' } })).car).toBeNull();
  });
  it('rejects malformed upstream results', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{bad')));
    expect((await decodeVin({ data: { vin: '1HGCM82633A004352' } })).car).toBeNull();
  });
  it('cancels an oversized response and returns no vehicle', async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(300001)); }, cancel });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream)));
    expect((await decodeVin({ data: { vin: '1HGCM82633A004352' } })).car).toBeNull();
    expect(cancel).toHaveBeenCalled();
  });
});