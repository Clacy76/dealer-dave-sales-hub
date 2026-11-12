import { describe, expect, it, vi } from 'vitest';
import { planVisit, executeVisit, type VisitMessage } from './visit';
const c=(body:string):VisitMessage=>({role:'customer',body});
const d=(body:string):VisitMessage=>({role:'dave',body});
const lot=[c('I want a test drive. I am on the lot'),d("Would you like to test drive it while you're here?"),c('Yes'),d('What name should I give the team?'),c('Demo Guest'),d('Where should the team find you?'),c('Beside the front entrance'),d('May I share these details with the dealership team?'),c('Yes')];
describe('Dave verified visit execution',()=>{
  it('never infers physical presence from a scan or payment interest',()=>{expect(planVisit([c('What payment can I get?')],10000)?.request).toBeUndefined();expect(planVisit([c('What payment can I get?')],10000)?.reply).toContain('physically');});
  it('on-lot affirmative asks for a test drive without requiring phone',async()=>{const p=planVisit(lot,null);expect(p?.request).toMatchObject({kind:'on_lot',phone:'',location:'Beside the front entrance',consent:true});const send=vi.fn().mockResolvedValue({queued:true});if(!p)throw Error('Missing plan');expect(await executeVisit(p,send)).toContain('sent');expect(send).toHaveBeenCalledTimes(1);});
  it('remote request collects local date/time and minimum contact, never books',async()=>{const p=planVisit([c('I am at home and want a test drive'),d('Would you like an appointment request?'),c('Yes'),d('What name should I give the team?'),c('Demo Guest'),d('What date and time would you like?'),c('Tomorrow at 10 AM'),c('demo@example.test'),d('May I share these details?'),c('Yes')],10000);expect(p?.request).toMatchObject({kind:'appointment',time:'Tomorrow at 10 AM',email:'demo@example.test'});if(!p)throw Error('Missing plan');expect(await executeVisit(p,async()=>({queued:true}))).toContain('not a booking');});
  it('missing price does not block the consented on-lot request',()=>expect(planVisit(lot,null)?.request?.kind).toBe('on_lot'));
  it('declined offers do not execute',()=>expect(planVisit([c('Test drive, on the lot'),d("Would you like to test drive it while you're here?"),c('No thanks')],10000)).toBeNull());
  it('failed tools never announce a sent request',async()=>{const p=planVisit(lot,null);if(!p)throw Error('Missing plan');expect(await executeVisit(p,async()=>{throw Error('offline');})).toContain('couldn’t send');});
  it('duplicates report the original pending request honestly',async()=>{const p=planVisit(lot,null);if(!p)throw Error('Missing plan');expect(await executeVisit(p,async()=>({queued:true,duplicate:true}))).toContain('haven’t sent another');});
  it('remembered presence avoids a repeated location question',()=>expect(planVisit([...lot,c('Yes please')],null)?.request?.location).toBe('Beside the front entrance'));
  it('cannot execute without explicit sharing consent',()=>expect(planVisit(lot.slice(0,-1),null)?.request).toBeUndefined());
  it('missing price offers a consented desk verification, then asks actual presence',()=>{const p=planVisit([c('What payment can I get?')],null);expect(p?.reply).toContain('ask the team to verify');expect(planVisit([c('What payment can I get?'),d(p?.reply??''),c('Yes')],null)?.reply).toContain('physically');});
  it('withdrawal cancels previously granted sharing consent',()=>expect(planVisit([...lot,c('Do not send that')],null)).toBeNull());
  it('completed discovery does not interrupt continued vehicle assistance',()=>expect(planVisit([...lot,c('What features does it have?')],null)).toBeNull());
});
describe('visit loop regressions', () => {
  const d = (b: string) => ({ role: 'dave', body: b }), c = (b: string) => ({ role: 'customer', body: b });
  it('lets unrelated follow-up questions reach the AI', () => {
    expect(planVisit([c('What would payments be?'), d('Are you physically at the dealership, or planning a visit?'), c('How many miles?')], 20000)).toBeNull();
  });
  it('treats "I am planning a visit" as remote', () => {
    expect(planVisit([c('Can I test drive it?'), d('Are you physically at the dealership, or planning a visit?'), c('I am planning a visit')], 20000)?.reply).toMatch(/appointment request/);
  });
  it('treats "I\'m here now" as on lot', () => {
    expect(planVisit([c('Can I test drive it?'), d('Are you physically at the dealership, or planning a visit?'), c("I'm here now")], 20000)?.reply).toMatch(/while you're here/);
  });
});
