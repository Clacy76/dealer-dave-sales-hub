import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ rpc: vi.fn(), facts: vi.fn(), greeting: vi.fn(), admit: vi.fn(), guest: vi.fn() }));
vi.mock('@tanstack/react-start/server', () => ({ getRequestHeader: () => 'Bearer fixture' }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => { let validate = (d: unknown) => d; const b = { middleware: () => b, inputValidator: (fn: (d: unknown) => unknown) => { validate = fn; return b; }, handler: (fn: (a: unknown) => unknown) => (a: { data: unknown; context: unknown }) => fn({ ...a, data: validate(a.data) }) }; return b; } }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
// Startup fixtures only; unmocked fail-closed direct handlers are covered by qr-entry-handlers.test.ts.
vi.mock('@/lib/consumer/qr-entry.server', () => ({ requireQrShopper: m.admit, requireSignShopper: m.admit, requireSignAccess: m.guest, bindingRpc: () => m.rpc }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: m.rpc }) }));
vi.mock('@/lib/qr/vehicle-facts.server', () => ({ qrVehicleFacts: m.facts }));
vi.mock('./qr-welcome', async original => ({ ...await original<object>(), shopperGreeting: m.greeting }));
vi.mock('./qr-entry',async original=>({...await original<object>(),entryReady:()=>true}));
import { vehicleChatStart } from '@/lib/dave/vehicle-chat.functions';
import { qrChatStart } from '@/lib/dave/qr.functions';
type H = (args: { data: unknown; context: { supabase: object } }) => Promise<{ greeting?: string; title?: string; messages?: {role:string;body:string}[] }>;
const context = { supabase: {} }, vehicle = '478afec8180147ba', sign = '8024f169ea109987e14907f0eb65a5a2';
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv('SUPABASE_URL', 'https://fixture.invalid'); vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'fixture'); m.admit.mockResolvedValue(undefined); m.greeting.mockReturnValue('fixture-opening'); m.facts.mockResolvedValue({ title: '2019 Chevrolet Silverado 1500', trim: 'RST' }); });
afterEach(() => vi.unstubAllEnvs());
describe('actual startup handlers use authorized resolved context, no duplicate greeting', () => {
  it.each(['en', 'es'])('vehicle %s startup uses exact scanned public facts, not a browser car/dealer', async lang => {
    m.rpc.mockResolvedValue({ error: null, data: { secret: 'fixture', greeting: 'legacy', title: 'legacy title', dealer: 'Hi Line Motors' } });
    const result = await (vehicleChatStart as unknown as H)({ data: { token: vehicle, lang, dealer: 'attacker', vehicle: 'wrong car' }, context });
    expect(m.facts).toHaveBeenCalledWith(vehicle); expect(m.admit).toHaveBeenCalledWith(context.supabase);
    expect(m.greeting).toHaveBeenCalledExactlyOnceWith({ dealer: 'Hi Line Motors', vehicle: '2019 Chevrolet Silverado 1500 RST' }, lang);
    expect(result.greeting).toBe('fixture-opening'); expect(result.title).toBe('2019 Chevrolet Silverado 1500 RST');
  });
  it.each(['qr', 'website'])('showroom %s startup uses resolved dealer/persona without claiming a vehicle', async entry => {
    m.rpc.mockResolvedValue({ error: null, data: { secret: 'fixture', context: { dealer: 'Hi Line Motors', assistant: 'Configured Guide' }, messages: [{role:'dave',body:'legacy'}] } });
    const result = await (qrChatStart as unknown as H)({ data: { token: sign, entry, vehicle: vehicle, ...(entry==='website'?{contact:{name:'Pat',phone:'+12145550123',consent:true}}:{}) }, context });
    expect(m.rpc).toHaveBeenCalledWith(entry==='website'?'dave_qr_hiline_start':'dave_qr_start_verified',entry==='website'?{_vehicle_token:vehicle,_contact:{name:'Pat',phone:'+12145550123',consent:true}}:{ _sign_token: sign, _entry: entry, _vehicle_token: vehicle }); expect(m.admit).toHaveBeenCalledWith(expect.anything(), null, true);
    expect(m.greeting).toHaveBeenCalledExactlyOnceWith({ dealer: 'Hi Line Motors', assistant: 'Configured Guide', source: entry }, 'en');
    expect(result.messages).toEqual([{role:'dave',body:'fixture-opening'}]); expect(m.facts).not.toHaveBeenCalled();
  });
  it('Hi Line website startup greets in the chosen Spanish', async () => {
    m.rpc.mockResolvedValue({ error: null, data: { secret: 'fixture', context: { dealer: 'Hi Line Motors' }, messages: [] } });
    await (qrChatStart as unknown as H)({ data: { token: sign, entry: 'website', language: 'es', contact:{name:'Pat',phone:'+12145550123',consent:true} }, context });
    expect(m.greeting).toHaveBeenCalledExactlyOnceWith({ dealer: 'Hi Line Motors', source: 'website' }, 'es');
  });
  it('rejects a non-token vehicle claim before the database', async () => {
    await expect(async () => (qrChatStart as unknown as H)({ data: { token: sign, entry: 'website', vehicle: 'invented' }, context })).rejects.toThrow(); expect(m.rpc).not.toHaveBeenCalled();
  });
  it('another configured website guest start uses only the public showroom RPC after the website-sign check', async () => {
    m.rpc.mockResolvedValue({ error: null, data: { secret: 'fixture', context: { dealer: 'Hi Line Motors' }, messages: [] } });
    await (qrChatStart as unknown as H)({ data: { token: '0'.repeat(32), entry: 'website', guest: true }, context });
    expect(m.guest).toHaveBeenCalledWith(null, '0'.repeat(32)); expect(m.rpc).toHaveBeenCalledWith('dave_qr_start', { _sign_token: '0'.repeat(32) }); expect(m.admit).not.toHaveBeenCalled();
  });
  it('guest start is refused for printed QR entry', async () => {
    await expect((qrChatStart as unknown as H)({ data: { token: sign, entry: 'qr', guest: true }, context })).rejects.toThrow(); expect(m.rpc).not.toHaveBeenCalled();
  });
  it('never replaces or repeats a returning transcript greeting', async () => {
    const messages = [{role:'dave',body:'original'},{role:'customer',body:'question'},{role:'dave',body:'answer'}];
    m.rpc.mockResolvedValue({ error: null, data: { secret: 'fixture', context: { dealer: 'Hi Line Motors' }, messages } });
    expect((await (qrChatStart as unknown as H)({ data: { token: sign }, context })).messages).toBe(messages);
  });
});