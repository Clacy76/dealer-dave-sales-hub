import { isAllowedTime, renderTemplate, validateTemplate, type Hours } from './engine';

export type CampaignDraft = { enabled: boolean; paused: boolean; windowDays: number; cadenceHours: number; maxPerMonth: number; channel: 'sms' | 'email'; offerId: string | null };
export const DEFAULT_MONTH_END: CampaignDraft = { enabled: false, paused: false, windowDays: 7, cadenceHours: 72, maxPerMonth: 2, channel: 'sms', offerId: null };
export type CampaignLead = { id: string; dealerId: string; name: string; status: string; enrollment: string; consent: string; hasContact: boolean; contactConsent: boolean; suppressed: boolean; purchased: boolean; takeover: boolean; vehicle: string | null; timezone?: string | null; intent?: number };
export type CampaignTouch = { customerId: string; dealerId: string; at: string; status: string; campaignMonth?: string | null };
export type CampaignOffer = { id: string; dealerId: string; approved: boolean; body: string; startsAt: string; expiresAt: string; subject?: string | null };
export type CampaignContext = { dealerId: string; dealerName: string; timezone: string; now: Date; hours: Hours; weeklyCap: number; dealerPaused: boolean; draft: CampaignDraft; touches: CampaignTouch[]; offers: CampaignOffer[] };
export function monthWindow(now: Date, timezone: string, days = 7) {
  if (!Number.isInteger(days) || days < 1 || days > 31) throw new Error('Window must be 1–31 calendar days.');
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const n = (key: string) => Number(parts.find(p => p.type === key)?.value);
  const year = n('year'), month = n('month'), day = n('day');
  const end = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = Math.max(1, end - days + 1);
  return { key: `${year}-${String(month).padStart(2, '0')}`, start, end, active: day >= start };
}
export function currentOffer(c: CampaignContext): CampaignOffer | null {
  return c.offers.find(o => o.id === c.draft.offerId && o.dealerId === c.dealerId && o.approved && Date.parse(o.startsAt) <= c.now.getTime() && Date.parse(o.expiresAt) > c.now.getTime() && !validateTemplate(`${o.subject ?? ''} ${o.body}`).length) ?? null;
}
export function campaignMessage(lead: CampaignLead, c: CampaignContext) {
  const neutral = 'Are you still considering the {vehicle}? What would need to change for you to feel comfortable moving forward—payment, down payment, trade value, or timing?';
  const offer = currentOffer(c);
  return renderTemplate(`${neutral}${offer ? `\n\n${offer.body}` : ''}`, c.draft.channel, { first_name: lead.name, vehicle: lead.vehicle, dealer_name: c.dealerName });
}
/** Review only: never reserves work or reports a send. Recompute from fresh facts before any future dispatch. */
export function reviewLead(lead: CampaignLead, c: CampaignContext): string | null {
  if (lead.dealerId !== c.dealerId) return 'Different dealership';
  if (!['new', 'contacted', 'engaged', 'qualified', 'appointment', 'negotiating', 'working', 'open'].includes(lead.status)) return 'Closed or unknown lead status';
  if (lead.purchased) return 'Purchased';
  if (lead.suppressed || !lead.contactConsent || lead.consent !== 'granted') return 'No current channel consent or suppressed';
  if (lead.takeover) return 'Human takeover';
  if (lead.enrollment !== 'active') return 'Not in active Dave follow-up';
  if (!lead.hasContact) return 'Missing channel contact';
  if (!c.draft.enabled || c.draft.paused || c.dealerPaused) return 'Campaign or dealership paused';
  const month = monthWindow(c.now, c.timezone, c.draft.windowDays);
  if (!month.active) return 'Outside month-end window';
  if (!isAllowedTime(c.now, c.timezone, c.hours) || !isAllowedTime(c.now, lead.timezone || c.timezone, c.hours)) return 'Quiet or closed hours';
  const touches = c.touches.filter(t => t.dealerId === c.dealerId && t.customerId === lead.id);
  if (touches.some(t => ['scheduled', 'claimed', 'sending', 'held', 'uncertain'].includes(t.status))) return 'Existing or uncertain follow-up work';
  const sent = touches.filter(t => ['sent', 'delivered'].includes(t.status));
  if (sent.some(t => !Number.isFinite(Date.parse(t.at)) || Date.parse(t.at) > c.now.getTime())) return 'Unverified touch timestamp';
  const recent = sent.filter(t => c.now.getTime() - Date.parse(t.at) < 7 * 86400000);
  if (recent.length >= c.weeklyCap) return 'Shared weekly cap';
  if (sent.some(t => c.now.getTime() - Date.parse(t.at) < c.draft.cadenceHours * 3600000)) return 'Shared cadence spacing';
  if (sent.filter(t => t.campaignMonth === month.key).length >= c.draft.maxPerMonth) return 'Monthly campaign cap';
  return null;
}
export function buildCampaignReview(leads: CampaignLead[], c: CampaignContext) {
  const unique = new Map<string, CampaignLead>();
  for (const lead of leads) if (lead.dealerId === c.dealerId && !unique.has(lead.id)) unique.set(lead.id, lead);
  return [...unique.values()].sort((a, b) => (b.intent ?? 0) - (a.intent ?? 0) || a.id.localeCompare(b.id)).map(lead => ({ id: lead.id, name: lead.name, vehicle: lead.vehicle, reason: reviewLead(lead, c), body: campaignMessage(lead, c) }));
}
export function replyReview(text: string, consent = false) {
  if (/\b(stop|unsubscribe|do not contact|don't contact|opt out)\b/i.test(text)) return { action: 'stop', outcome: 'Stop follow-up; never send another campaign message.' };
  if (/not interested|no thanks/i.test(text)) return { action: 'pause', outcome: 'Pause and ask whether they prefer no further vehicle follow-up.' };
  if (/\b(payment|down payment|trade|appraisal)\b/i.test(text)) return { action: consent ? 'desk_request' : 'ask_consent', outcome: 'Offer optional desk or sale-only appraisal help. A request is not sent until the existing tool confirms success.' };
  if (/\b(timing|appointment|later|test drive)\b/i.test(text)) return { action: consent ? 'appointment_request' : 'ask_consent', outcome: 'Collect preferred date/time and minimum contact; pending request only, not a confirmed booking.' };
  if (/\b(sold|unavailable)\b/i.test(text)) return { action: 'comparables', outcome: 'Use current same-dealer inventory and existing hard-filter-first aging ranking; ask what is flexible, never invent availability or savings.' };
  return { action: 'clarify', outcome: 'Ask what would need to change; do not notify staff without consent.' };
}