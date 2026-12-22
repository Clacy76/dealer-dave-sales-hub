/** Server-only helpers for the marketplace network. The functions called here exist only once docs/remediation/16-marketplace-network.sql is applied. */
import { createClient } from '@supabase/supabase-js';
import { MARKETPLACE_NETWORK_READY, requireReleaseGate } from '@/lib/release-gates';
import { networkError } from './network';

type Rpc = { rpc(name: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> };
/** Fail closed: no network function reaches the database while the release gate is off. */
export async function networkRpc(sb: unknown, name: string, args: Record<string, unknown>, fallback: string): Promise<unknown> {
  requireReleaseGate(MARKETPLACE_NETWORK_READY, 'The DealerIQ network');
  const r = await (sb as Rpc).rpc(name, args);
  if (r.error) throw new Error(networkError(r.error.message, fallback));
  return r.data;
}
/** Signed-out client for the two public lookups only. */
export function publicClient(): unknown {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
  return createClient(process.env['SUPABASE_URL']!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization'); h.set('apikey', key); return fetch(input, { ...init, headers: h }); } },
  });
}
