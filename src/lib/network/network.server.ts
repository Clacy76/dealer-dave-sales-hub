/** Server-only helpers for the marketplace network. The functions called here exist only once docs/remediation/16-marketplace-network.sql is applied. */
import { createClient } from '@supabase/supabase-js';
import { MARKETPLACE_NETWORK_READY, NETWORK_EMPLOYER_ENROLLMENT_READY, requireReleaseGate } from '@/lib/release-gates';
import { networkError } from './network';

type Rpc = { rpc(name: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> };
/** The only database functions the employer-enrollment release may call. Everything else needs the full network gate. */
export const EMPLOYER_RELEASE_FUNCTIONS: ReadonlySet<string> = new Set(['network_org_enroll', 'network_org_mine', 'network_org_queue', 'network_org_review', 'network_code_info', 'network_attribute']);
/** Fail closed: no network function reaches the database while its release gate is off. */
export async function networkRpc(sb: unknown, name: string, args: Record<string, unknown>, fallback: string, gates = { network: MARKETPLACE_NETWORK_READY, employer: NETWORK_EMPLOYER_ENROLLMENT_READY }): Promise<unknown> {
  requireReleaseGate(gates.network || (gates.employer && EMPLOYER_RELEASE_FUNCTIONS.has(name)), 'The DealerIQ network');
  const r = await (sb as Rpc).rpc(name, args);
  if (r.error) throw new Error(networkError(r.error.message, fallback));
  return r.data;
}
/** Signed-out client for the public lookups only. */
export function publicClient(): unknown {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
  return createClient(process.env['SUPABASE_URL']!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization'); h.set('apikey', key); return fetch(input, { ...init, headers: h }); } },
  });
}
