import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { Database } from '@/integrations/supabase/types';
import { HILINE_WEBSITE_BINDING_READY, QR_SIGN_BINDING_READY, QR_VERIFICATION_PENDING, requireQrVerifiedContract, verifiedShopper } from './qr-entry';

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
export async function requireSignShopper(sb: SupabaseClient<Database>, secret: string | null, ready = QR_SIGN_BINDING_READY || HILINE_WEBSITE_BINDING_READY) {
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

/**
 * Owner-directed Nov 23 rollback: anonymous guest shopping ONLY for reviewed website-embed signs, on the existing
 * public showroom RPCs (sign/dealer scope, hourly/turn limits, consented submission). Grants no verified access.
 */
export async function requireWebsiteGuest(token: string, secret: string | null) {
  const { WEBSITE_EMBEDS } = await import('@/lib/dave/website-embed');
  const { HILINE_EMBED_SIGN } = await import('@/lib/dave/website-embed');
  if (token === HILINE_EMBED_SIGN) throw new Error('Hi Line website chat requires verified email and contact phone');
  if (!WEBSITE_EMBEDS.some(e => e.sign === token)) throw new Error('Guest chat is not available here');
  if (secret === null) return;
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Chat access expired or invalid');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const sign = await supabaseAdmin.from('signage_signs').select('id').eq('token', token).maybeSingle();
  const chat = sign.data ? await supabaseAdmin.from('dave_qr_chats').select('id').eq('secret_hash', hash).eq('sign_id', sign.data.id).gt('expires_at', new Date().toISOString()).is('revoked_at', null).maybeSingle() : null;
  if (!chat?.data) throw new Error('Chat access expired or invalid');
}
/** Guest (website sign) or verified account-bound sign access; bearer is read from the request when present. */
export async function requireSignAccess(secret: string | null, guest: string | undefined) {
  if (guest) return requireWebsiteGuest(guest, secret);
  const authorization = getRequestHeader('Authorization');
  const url=process.env['SUPABASE_URL'],key=process.env['SUPABASE_PUBLISHABLE_KEY'];
  if(!authorization?.startsWith('Bearer ')||!url||!key)throw new Error('Verify your email before chatting');
  const sb=createClient<Database>(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  await requireSignShopper(sb, secret);
}
