import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { CalendarClock, RefreshCw, Download, Pause } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { monthEndAudience } from '@/lib/followup/month-end.functions';
import { DEFAULT_MONTH_END, buildCampaignReview, monthWindow, replyReview, type CampaignContext } from '@/lib/followup/month-end';

export function MonthEndPush({ dealershipId }: { dealershipId: string }) {
  const [draft, setDraft] = useState({ ...DEFAULT_MONTH_END });
  const [reply, setReply] = useState('');
  const fetchAudience = useServerFn(monthEndAudience);
  const review = useMutation({ mutationFn: () => fetchAudience({ data: { dealershipId, channel: draft.channel } }) });
  const data = review.data;
  const context: CampaignContext | null = data ? { dealerId: dealershipId, dealerName: data.dealer.name, timezone: data.dealer.timezone, now: new Date(data.reviewedAt), draft,
    hours: { businessStart: data.settings.business_start, businessEnd: data.settings.business_end, quietStart: data.settings.quiet_start, quietEnd: data.settings.quiet_end },
    dealerPaused: data.settings.paused, weeklyCap: data.settings.max_touches_per_week, touches: data.touches, offers: [] } : null;
  const rows = data && context ? buildCampaignReview(data.leads, context) : [];
  const window = context ? monthWindow(context.now, context.timezone, draft.windowDays) : null;
  const download = () => {
    const payload = { kind: 'month-end-review-only', dealershipId, draft, timezone: data?.dealer.timezone ?? null, reviewedAt: data?.reviewedAt ?? null, delivery: 'blocked', audience: rows };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'month-end-push-review.json'; a.click(); URL.revokeObjectURL(url);
  };
  return <section className="space-y-4 border-y border-border py-5" aria-label="Month-End Push">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-display text-xl font-bold"><CalendarClock className="size-5 text-primary" />Month-End Push</h2><span className="text-sm font-medium text-kpi-amber">Review only · delivery blocked</span></div>
    <p className="text-sm text-muted-foreground">Recurring campaign preparation. These settings are an unsaved session draft; no customers are queued or contacted. Existing outbound safety locks remain on.</p>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="flex items-center gap-3"><Switch id="me-enabled" checked={draft.enabled} onCheckedChange={enabled => setDraft({ ...draft, enabled })} /><Label htmlFor="me-enabled">Enable in draft</Label></div>
      <div><Label htmlFor="me-days">Last calendar days</Label><Input id="me-days" type="number" min={1} max={31} value={draft.windowDays} onChange={e => setDraft({ ...draft, windowDays: Math.min(31, Math.max(1, Number(e.target.value) || 7)) })} /></div>
      <div><Label htmlFor="me-cadence">Minimum spacing (hours)</Label><Input id="me-cadence" type="number" min={24} max={720} value={draft.cadenceHours} onChange={e => setDraft({ ...draft, cadenceHours: Math.min(720, Math.max(24, Number(e.target.value) || 72)) })} /></div>
      <div><Label htmlFor="me-cap">Campaign touches per month</Label><Input id="me-cap" type="number" min={1} max={3} value={draft.maxPerMonth} onChange={e => setDraft({ ...draft, maxPerMonth: Math.min(3, Math.max(1, Number(e.target.value) || 2)) })} /></div>
    </div>
    <div className="flex flex-wrap gap-2">
      {(['sms', 'email'] as const).map(channel => <Button key={channel} variant={draft.channel === channel ? 'default' : 'outline'} size="sm" aria-pressed={draft.channel === channel} onClick={() => { setDraft({ ...draft, channel }); review.reset(); }}>{channel === 'sms' ? 'Text' : 'Email'}</Button>)}
      <Button size="sm" variant="outline" aria-pressed={draft.paused} onClick={() => setDraft({ ...draft, paused: !draft.paused })}><Pause className="size-4" />{draft.paused ? 'Resume draft' : 'Pause draft'}</Button>
      <Button size="sm" disabled={review.isPending} onClick={() => review.mutate()}><RefreshCw className="size-4" />{review.isPending ? 'Reviewing…' : 'Review audience'}</Button>
      <Button size="sm" variant="outline" onClick={download}><Download className="size-4" />Download review</Button>
    </div>
    {review.error && <p role="alert" className="text-sm text-destructive">{review.error.message}</p>}
    {data && <>
      <p className="text-sm">{data.dealer.timezone} · {window?.key}, days {window?.start}–{window?.end} · {window?.active ? 'Inside window' : 'Outside window'} · {rows.filter(r => !r.reason).length} eligible now / {rows.length} enrolled leads reviewed · shared cap {data.settings.max_touches_per_week}/week</p>
      <p className="text-xs text-muted-foreground">Snapshot: {new Date(data.reviewedAt).toLocaleString()}. Existing or uncertain ordinary follow-up work suppresses campaign eligibility. Unknown customer timezone uses dealer timezone.</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border"><th className="py-2 pr-3">Customer</th><th className="py-2 pr-3">Vehicle interest</th><th className="py-2">Review</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-b border-border"><td className="py-2 pr-3">{row.name || 'Customer'}</td><td className="py-2 pr-3">{row.vehicle || 'Not recorded'}</td><td className="py-2">{row.reason || 'Eligible for review — not queued'}</td></tr>)}</tbody></table></div>
      {!rows.length && <p className="text-sm text-muted-foreground">No enrolled leads to review.</p>}
      {rows[0] && <blockquote className="border-l-2 border-primary pl-3 text-sm whitespace-pre-wrap">{rows[0].body}</blockquote>}
    </>}
    <div className="space-y-2"><h3 className="font-semibold">Approved offers</h3><p className="text-sm text-muted-foreground">None linked. An approved template alone is not a verified offer or expiry. Offer approval and durable expiry controls are not available; previews use neutral vehicle wording only.</p></div>
    <div className="space-y-2"><Label htmlFor="me-reply">Reply routing review — no actions sent</Label><Input id="me-reply" value={reply} onChange={e => setReply(e.target.value)} placeholder="Payment, trade, timing, not interested…" />{reply && <p className="text-sm text-muted-foreground">{replyReview(reply).outcome}</p>}</div>
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">{['Queued', 'Sent', 'Delivered', 'Failed', 'Replies', 'Appointments', 'Sales', 'Attributed results'].map(label => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">Not available</dd></div>)}</dl>
    <p className="text-sm text-kpi-amber">Blocked: durable campaign settings/queue, shared send-time reservation and suppression, verified provider idempotency/reconciliation, inbound campaign reply routing and delivery/attribution receipts. No campaign schedule is installed.</p>
  </section>;
}