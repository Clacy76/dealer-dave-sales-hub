import {expect,it,vi} from 'vitest';
import {pendingEmailInvitations,sendPendingInvitationEmails} from './pending-invitation-email';
const now=Date.parse('2026-12-10T17:27:00Z');
const invitation={id:'pending',email:'synthetic@example.test',source:'roster',accepted_at:null,expires_at:'2026-12-13T17:27:00Z'};
it('includes all 18 pending roster invitations without changing their records',()=>{
 const rows=Array.from({length:18},(_,i)=>({...invitation,id:String(i)}));
 expect(pendingEmailInvitations(rows,now)).toHaveLength(18);
 expect(rows.every(row=>row.accepted_at===null)).toBe(true);
});
it('never resends accepted invitations',()=>expect(pendingEmailInvitations([{...invitation,accepted_at:'2026-12-10T16:00:00Z'}],now)).toEqual([]));
it('never sends expired invitations',()=>expect(pendingEmailInvitations([{...invitation,expires_at:'2026-12-10T17:27:00Z'}],now)).toEqual([]));
it('keeps email-code onboarding separate',()=>expect(pendingEmailInvitations([{...invitation,source:'direct_email_code'}],now)).toEqual([]));
it('reports individual failures without claiming every email was sent',async()=>{
 const send=vi.fn().mockResolvedValueOnce({ok:true}).mockResolvedValueOnce({ok:false,message:'Address suppressed'}).mockRejectedValueOnce(new Error('Unavailable'));
 const results=await sendPendingInvitationEmails([invitation,{...invitation,id:'2'},{...invitation,id:'3'}],send);
 expect(send.mock.calls.map(call=>call[0])).toEqual(['pending','2','3']);
 expect(results.map(result=>result.ok)).toEqual([true,false,false]);
 expect(results[1]?.message).toBe('Address suppressed');
});