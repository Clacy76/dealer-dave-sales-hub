import {describe,it,expect} from 'vitest';
import {localDay,PlanInput,socialBlocker} from './model';
describe('daily Game Plan rules',()=>{
 it('preserves a 25-call per-person target',()=>{const p=PlanInput.parse({dealershipId:'10000000-0000-4000-8000-000000000001',day:'2026-11-18',priorities:'Calls',targets:[{user_id:'20000000-0000-4000-8000-000000000001',label:'Calls',quantity:25,kind:'calls'}]});expect(p.targets[0]?.quantity).toBe(25);});
 it('uses dealership local date across UTC midnight',()=>expect(localDay(new Date('2026-11-19T02:00:00Z'),'America/Chicago')).toBe('2026-11-18'));
 it('handles daylight saving time without assuming 24-hour days',()=>expect(localDay(new Date('2026-11-01T05:30:00Z'),'America/Chicago')).toBe('2026-11-01'));
 it('rejects missing person and negative targets',()=>expect(PlanInput.safeParse({dealershipId:'10000000-0000-4000-8000-000000000001',day:'2026-11-18',priorities:'Calls',targets:[{quantity:-1,label:'Calls',kind:'calls'}]}).success).toBe(false));
 it('never treats unbound personal LinkedIn as connected',()=>expect(socialBlocker('linkedin','personal',false)).toContain('not bound to a verified salesperson'));
});