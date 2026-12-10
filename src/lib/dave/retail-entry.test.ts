import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ shop: vi.fn(), ai: vi.fn(), rpc: vi.fn(), update: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({createServerFn: () => {const b = {middleware: () => b, inputValidator: () => b, handler: (fn: unknown) => fn}; return b;}}));
vi.mock('@tanstack/react-start/server', () => ({getRequestHeader: () => undefined}));
vi.mock('@/integrations/supabase/auth-middleware', () => ({requireSupabaseAuth: {}}));
vi.mock('@/lib/consumer/qr-entry.server', () => ({requireSignAccess: async () => {}, bindingRpc: () => m.rpc}));
vi.mock('@supabase/supabase-js', () => ({createClient: () => ({rpc: m.rpc})}));
vi.mock('./shopping.server', () => ({shoppingInventory: m.shop, authorizeShopping: async () => ({dealer: 'Fixture dealer', dealerId: 'dealer', transcript: [], signChatId: 'chat'}), admitPublicAi: async () => {throw new Error('Retail answers must not use paid AI');}}));
vi.mock('./acquisition.server', () => ({acquisitionTurn: async () => null}));
vi.mock('@lovable.dev/ai-gateway', () => ({generateResponse: m.ai}));
vi.mock('@/integrations/supabase/client.server', () => ({supabaseAdmin: {from: (table: string) => {
  const q = {select: () => q, eq: () => q, update: m.update, maybeSingle: async () => ({data: table === 'dave_qr_chats' ? {last_request: null, turns: 0, conversation_id: null, facts: {}} : null})};
  m.update.mockImplementation(() => {const u = {eq: () => u, select: async () => ({data: [{id: 'chat'}], error: null})}; return u;});
  return q;
}}}));
import { cardShoppingTurn } from './shopping.functions';
import { qrChatTurn } from './qr.functions';
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('SUPABASE_URL', 'https://fixture.invalid'); vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'fixture');
  m.shop.mockResolvedValue({ctx: {dealer: 'Fixture dealer'}, active: {title: '2024 Volkswagen Atlas', price: 31665}, vehicles: [], preferences: {hasColorAlternatives: false}});
  m.rpc.mockImplementation(async (name: string) => ({error: null, data: name === 'dave_qr_inventory' ? {vehicles: [], total: 0, page: 0} : {reply: 'placeholder', inventory: {vehicles: [], total: 0}}}));
});
it('salesperson card answers the selected saved retail price without AI', async () => {
  const handler = cardShoppingTurn as unknown as (args: {data: unknown}) => Promise<{reply: string}>;
  const result = await handler({data: {token: 'fixturecard', selected: '426e109f620e48bf', message: "What's the price on this one?", history: [], filters: {}, language: 'en'}});
  expect(result.reply).toContain('$31,665'); expect(m.ai).not.toHaveBeenCalled();
});
it('showroom and website turn saves the selected retail price instead of a model reply', async () => {
  const handler = qrChatTurn as unknown as (args: {data: unknown}) => Promise<{reply: string}>;
  const result = await handler({data: {secret: 'fixture', request: 'request', message: "What's the price on this one?", criteria: {sort: 'price'}, language: 'en'}});
  expect(result.reply).toContain('$31,665'); expect(m.ai).not.toHaveBeenCalled();
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({last_response: expect.objectContaining({reply: result.reply})}));
});