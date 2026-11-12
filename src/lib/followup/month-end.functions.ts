import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { CampaignLead, CampaignTouch } from './month-end';

export const monthEndAudience = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ dealershipId: z.string().uuid(), channel: z.enum(['sms', 'email']) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const d = data.dealershipId;
    const manager = await sb.rpc('is_dealer_manager', { _u: context.userId, _d: d });
    if (manager.error || manager.data !== true) throw new Error('Only dealership owners and sales managers can review Month-End Push.');
    // Bounded full snapshots: a truncated review fails closed instead of reporting a false audience count.
    const [enrollments, customers, consents, conversations, deals, touches] = await Promise.all([
      sb.from('followup_enrollments').select('customer_id,status,stop_reason').eq('dealership_id', d).limit(1000),
      sb.from('customers').select('id,first_name,last_name,status,email,phone,contact_consent_at,vehicle_id').eq('dealership_id', d).limit(1000),
      sb.from('followup_consents').select('customer_id,status,created_at').eq('dealership_id', d).eq('channel', data.channel).order('created_at', { ascending: false }).limit(1000),
      sb.from('conversations').select('customer_id,taken_over_by,handler,handoff_claimed_by,handoff_status,status').eq('dealership_id', d).limit(1000),
      sb.from('deals').select('customer_id,status').eq('dealership_id', d).limit(1000),
      sb.from('followup_touches').select('customer_id,status,scheduled_for,last_attempt_at').eq('dealership_id', d).order('scheduled_for', { ascending: false }).limit(1000),
    ]);
    for (const result of [enrollments, customers, consents, conversations, deals, touches]) {
      if (result.error) throw new Error('Month-end review unavailable: a required follow-up data read failed.');
      if ((result.data?.length ?? 0) >= 1000) throw new Error('Audience exceeds the safe review limit. A paginated durable campaign contract is required.');
    }
    const [vehicles, dealer, settings, templates] = await Promise.all([
      sb.from('vehicles').select('id,year,make,model').eq('dealership_id', d).limit(1000),
      sb.from('dealerships').select('name,timezone').eq('id', d).single(),
      sb.from('followup_settings').select('*').eq('dealership_id', d).maybeSingle(),
      sb.from('followup_templates').select('id,name,body,subject,status').eq('dealership_id', d).eq('channel', data.channel).limit(1000),
    ]);
    if (vehicles.error || dealer.error || settings.error || templates.error || !dealer.data?.timezone || !settings.data) throw new Error('Set dealership timezone and follow-up contact rules before reviewing a campaign.');
    const leads: CampaignLead[] = (customers.data ?? []).filter(c => enrollments.data?.some(e => e.customer_id === c.id)).map(c => {
      const es = enrollments.data?.filter(e => e.customer_id === c.id) ?? [];
      const cs = consents.data?.filter(s => s.customer_id === c.id) ?? [];
      const v = vehicles.data?.find(v => v.id === c.vehicle_id);
      return { id: c.id, dealerId: d, name: [c.first_name, c.last_name].filter(Boolean).join(' '), status: c.status,
        enrollment: es.some(e => e.status !== 'active') ? 'suppressed' : 'active', consent: cs[0]?.status ?? 'none',
        hasContact: !!(data.channel === 'sms' ? c.phone : c.email), contactConsent: !!c.contact_consent_at,
        suppressed: es.some(e => !!e.stop_reason) || cs.some(s => s.created_at === cs[0]?.created_at && s.status !== 'granted'),
        purchased: deals.data?.some(deal => deal.customer_id === c.id && ['sold', 'delivered', 'funded', 'contracted'].includes(deal.status)) ?? false,
        takeover: conversations.data?.some(conv => conv.customer_id === c.id && (!!conv.taken_over_by || !!conv.handoff_claimed_by || conv.handler !== 'dave' || ['claimed', 'acknowledged'].includes(conv.handoff_status))) ?? false,
        vehicle: v ? [v.year, v.make, v.model].join(' ') : null };
    });
    const history: CampaignTouch[] = (touches.data ?? []).map(t => ({ customerId: t.customer_id, dealerId: d, status: t.status, at: ['sent', 'delivered'].includes(t.status) ? t.last_attempt_at ?? '' : t.scheduled_for }));
    return { leads, touches: history, dealer: dealer.data, settings: settings.data, templates: templates.data ?? [], reviewedAt: new Date().toISOString(), delivery: 'blocked' as const };
  });