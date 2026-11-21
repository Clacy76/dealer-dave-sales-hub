import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { Database } from '@/integrations/supabase/types';
import { requireQrVerifiedContract, verifiedShopper } from './qr-entry';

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