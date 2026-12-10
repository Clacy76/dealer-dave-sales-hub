export type PendingEmailInvitation = {id:string;email:string;source:string|null;accepted_at:string|null;expires_at:string};

/** Only explicit traditional invitation sends; code onboarding and settled invitations stay separate. */
export function pendingEmailInvitations<T extends PendingEmailInvitation>(invitations:readonly T[], now:number):T[] {
  return invitations.filter(i=>!i.accepted_at && i.source!=='direct_email_code' && Date.parse(i.expires_at)>now);
}

export async function sendPendingInvitationEmails(invitations:readonly PendingEmailInvitation[], send:(id:string)=>Promise<{ok:boolean;message?:string}>) {
  const outcomes:{email:string;ok:boolean;message:string}[]=[];
  for(const invitation of invitations) {
    try {
      const result=await send(invitation.id);
      outcomes.push({email:invitation.email,ok:result.ok,message:result.ok?'Email sent · acceptance pending':result.message??'Email was not sent.'});
    } catch { outcomes.push({email:invitation.email,ok:false,message:'Email was not sent. Retry this invitation individually.'}); }
  }
  return outcomes;
}