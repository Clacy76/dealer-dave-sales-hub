import {sessionChannel, type Channel} from '@/lib/analytics/website-chat';

export type SessionKind='vehicle'|'website';
export type ShopperSession={id:string;kind:SessionKind;title:string;createdAt:string;lastActiveAt:string|null;turns:number;conversationId:string|null;test:boolean;expired:boolean;channel:Channel};
export type SessionTurn={role:'customer'|'dave';body:string;input:'voice'|'text'|'select'|'unknown'};
/** No internal entries, contact columns, bearer secrets or raw audio leave the reader. */
export function sessionTurns(transcript:unknown):SessionTurn[] {
  if(!Array.isArray(transcript))return [];
  return transcript.flatMap((entry:unknown)=>{
    if(!entry||typeof entry!=='object')return [];
    const e=entry as Record<string,unknown>;
    if((e['role']!=='customer'&&e['role']!=='dave')||typeof e['body']!=='string')return [];
    const input=e['input']==='voice'||e['input']==='text'||e['input']==='select'?e['input']:'unknown';
    return [{role:e['role'],body:e['body'],input} as SessionTurn];
  });
}
export function sessionDetail(transcript:unknown){return {messages:sessionTurns(transcript),channel:sessionChannel(transcript)};}
/** Show completed persisted shopper/reply pairs; an admitted trailing shopper turn is still pending. */
export function completedSessionDetail(transcript:unknown) {
  const detail=sessionDetail(transcript),messages:SessionTurn[]=[],pending:SessionTurn[]=[];
  let completed=0;
  for(const turn of detail.messages){
    if(turn.role==='customer'){pending.push(turn);continue;}
    if(pending.length){messages.push(...pending,turn);completed+=pending.length;pending.length=0;}
    else messages.push(turn);
  }
  return {messages,channel:detail.channel,completedTurns:completed};
}
export function sessionActivity(session:ShopperSession,observedAt:string|null,now:number) {
  const last=observedAt??session.lastActiveAt;
  return {lastAt:last,recent:!session.expired&&last!==null&&now-Date.parse(last)>=0&&now-Date.parse(last)<120000,observed:observedAt!==null};
}