/** Pure website/QR chat analytics aggregation. Never authorizes reads; callers must scope rows first. */
export type ChatRow={dealership_id:string;dealership_name:string;sign_id:string|null;sign_name:string|null;campaign:string|null;created_at:string;turns:number|null;conversation_id:string|null;transcript:unknown};
export type Channel='website'|'qr'|'unknown';
export type ChatSummary={sessions:number;turns:number;handoffs:number;nonLead:number;channel:Record<Channel,number>;customerTurns:{voice:number;text:number;select:number;unknown:number}};
type Entry={role?:unknown;entry?:unknown;input?:unknown};
const entries=(t:unknown):Entry[]=>Array.isArray(t)?t.filter((e):e is Entry=>!!e&&typeof e==='object'):[];
/** Historical sessions predate instrumentation and share the sign token across website and QR, so they are unknown. */
export function sessionChannel(transcript:unknown):Channel{
  const tagged=entries(transcript).find(e=>e.role==='customer'&&(e.entry==='website'||e.entry==='qr'));
  return tagged?(tagged.entry as Channel):'unknown';
}
export function summarize(rows:readonly ChatRow[]):ChatSummary{
  const s:ChatSummary={sessions:0,turns:0,handoffs:0,nonLead:0,channel:{website:0,qr:0,unknown:0},customerTurns:{voice:0,text:0,select:0,unknown:0}};
  for(const r of rows){
    s.sessions++;s.turns+=Math.max(0,r.turns??0);
    if(r.conversation_id)s.handoffs++;else s.nonLead++;
    s.channel[sessionChannel(r.transcript)]++;
    for(const e of entries(r.transcript)){if(e.role!=='customer')continue;
      if(e.input==='voice'||e.input==='text'||e.input==='select')s.customerTurns[e.input]++;else s.customerTurns.unknown++;}
  }
  return s;
}
export function bySource(rows:readonly ChatRow[]){
  const m=new Map<string,{dealershipId:string;dealership:string;source:string;campaign:string|null;rows:ChatRow[]}>();
  for(const r of rows){const k=`${r.dealership_id}:${r.sign_id??'none'}`;const g=m.get(k)??{dealershipId:r.dealership_id,dealership:r.dealership_name,source:r.sign_name??'Unnamed source',campaign:r.campaign,rows:[]};g.rows.push(r);m.set(k,g);}
  return [...m.values()].map(g=>({dealershipId:g.dealershipId,dealership:g.dealership,source:g.source,campaign:g.campaign,...summarize(g.rows)})).sort((a,b)=>b.sessions-a.sessions);
}
