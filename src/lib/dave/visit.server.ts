import type { SupabaseClient } from '@supabase/supabase-js';
import { authorizeShopping } from './shopping.server';
import { planVisit, executeVisit, type VisitMessage } from './visit';
import { CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate } from '../release-gates';

/** Shared execution boundary for typed chat and realtime backend delegations. */
export async function visitTurn(secret: string, selected: string, messages: VisitMessage[], price: number | null) {
  const plan = planVisit(messages, price);
  if (!plan) return null;
  return executeVisit(plan, async request => {
    requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, 'Customer assistance');
    const ctx = await authorizeShopping({kind:'vehicle',access:secret});
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    // Service-only atomic RPC remains unavailable until isolated schema validation/approval.
    const client: SupabaseClient = supabaseAdmin;
    const r = await client.rpc('dave_vehicle_visit_request', {_secret:secret,_token:selected,_input:request});
    if (r.error || !r.data || typeof r.data !== 'object' || r.data.dealership_id !== ctx.dealerId) throw Error('Request not confirmed');
    return {queued:r.data.queued === true,duplicate:r.data.duplicate === true};
  });
}