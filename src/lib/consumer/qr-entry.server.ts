import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { Database } from '@/integrations/supabase/types';
import { QR_SIGN_BINDING_READY, QR_VERIFICATION_PENDING, requireQrVerifiedContract, verifiedShopper } from './qr-entry';

export async function requireVerifiedShopper(sb: SupabaseClient<Database>) {
  const { data, error } = await sb.auth.getUser();
  if (error || !verifiedShopper(data.user)) throw new Error('Verify your email before chatting');
  const user = data.user;
  if (!user?.email) throw new Error('Verify your email before chatting');
  return { id: user.id, email: user.email.toLowerCase() };
}

/** Fails before legacy secret-only RPCs, reads or AI; the shared database is not yet safe to enable. */
export async function requireQrShopper(sb: SupabaseClient<Database>) {
  await requireVerifiedShopper(sb);
  requireQrVerifiedContract();
  // Enabling requires replacing this lock with the reviewed atomic DB binding contract.
  throw new Error(`Verified session binding is not installed for this account`);
}

/** Conditional boundary for the shared inventory endpoint; unrelated public card shopping stays unchanged. */
export async function requireQrShopperRequest() {
  const authorization = getRequestHeader('Authorization');
  const url=process.env['SUPABASE_URL'],key=process.env['SUPABASE_PUBLISHABLE_KEY'];
  if(!authorization?.startsWith('Bearer ')||!url||!key)throw new Error('Verify your email before chatting');
  const sb=createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  return requireQrShopper(sb);
}
type BindingRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
/** Rpc names not yet in generated types until docs/remediation/10 is applied. */
export const bindingRpc = (sb: SupabaseClient<Database>) => (sb.rpc as unknown as BindingRpc).bind(sb);

/**
 * Sign (showroom/website) chats: verified identity, then — for every secret-based call — the database confirms
 * as THIS caller that the chat is bound to their account. Runs before any legacy secret RPC, read or AI.
 */
export async function requireSignShopper(sb: SupabaseClient<Database>, secret: string | null, ready = QR_SIGN_BINDING_READY) {
  const user = await requireVerifiedShopper(sb);
  if (!ready) throw new Error(QR_VERIFICATION_PENDING);
  if (secret === null) return user;
  const { data, error } = await bindingRpc(sb)('dave_qr_verified_access', { _secret: secret });
  if (error || data !== true) throw new Error('This chat belongs to a different or expired session. Please verify again.');
  return user;
}
export async function requireSignShopperRequest(secret: string) {
  const authorization = getRequestHeader('Authorization');
  const url=process.env['SUPABASE_URL'],key=process.env['SUPABASE_PUBLISHABLE_KEY'];
  if(!authorization?.startsWith('Bearer ')||!url||!key)throw new Error('Verify your email before chatting');
  const sb=createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  return requireSignShopper(sb, secret);
}
