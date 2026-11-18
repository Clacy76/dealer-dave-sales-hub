import { z } from 'zod';
export const Target = z.object({ user_id: z.string().uuid(), label: z.string().trim().min(1).max(100), quantity: z.number().int().min(1).max(10000), kind: z.enum(['calls','social','other']) });
export const PlanInput = z.object({ dealershipId: z.string().uuid(), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), priorities: z.string().trim().min(1).max(2000), targets: z.array(Target).max(100) });
export type DailyTarget = z.infer<typeof Target> & { id: string; reported: number; acknowledged_at: string | null; task_id: string; task_status: string; name: string };
export type DailyPlan = { id: string; day: string; timezone: string; priorities: string; published_at: string | null; sender: string; targets: DailyTarget[]; recipients: { user_id: string; name: string; acknowledged_at: string | null }[] };
export type PlanState = { today: string; timezone: string; manager: boolean; plan: DailyPlan | null };
export function localDay(now: Date, timezone: string) {
 const parts = new Intl.DateTimeFormat('en-US',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');
}
export const socialBlocker = (channel: string, scope: string, bound: boolean) => channel === 'linkedin'
 ? `${scope === 'personal' ? 'Personal LinkedIn OAuth client and member posting permission are not configured.' : 'No authorized LinkedIn organization connection or posting adapter.'}${scope === 'personal' && !bound ? ' Account is not bound to a verified salesperson.' : ''}`
 : `No authorized ${channel === 'facebook' ? 'Facebook Page' : 'Instagram professional account'} connection or publishing adapter.${scope === 'personal' && !bound ? ' Account is not bound to a verified salesperson.' : ''}`;