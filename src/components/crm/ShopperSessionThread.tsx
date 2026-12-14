import {useEffect,useRef} from 'react';
import {Link} from '@tanstack/react-router';
import {useQuery} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {shopperSessionTranscript} from '@/lib/crm/shopper-sessions.functions';
import {stripSelectionTag} from '@/lib/crm/handoff-presence';
import type {ShopperSession} from '@/lib/crm/shopper-sessions';

export function ShopperSessionThread({session,dealershipId,scope='d'}:{session:ShopperSession;dealershipId:string;scope?:'c'|'d'}) {
  const read=useServerFn(shopperSessionTranscript);
  const q=useQuery({queryKey:['shopper-session-transcript',dealershipId,session.kind,session.id],queryFn:()=>read({data:{dealershipId,kind:session.kind,id:session.id}}),refetchInterval:5000,refetchIntervalInBackground:false,retry:false});
  const end=useRef<HTMLDivElement>(null),following=useRef(true);
  useEffect(()=>{if(following.current)end.current?.scrollIntoView({block:'nearest'});},[q.data]);
  const channel=q.data?.channel==='website'?'Website':q.data?.channel==='qr'||session.kind==='vehicle'?'Vehicle QR':'Channel unknown';
  return <section aria-label="Saved shopper session" className="flex min-w-0 flex-col rounded-lg border bg-card">
    <header className="space-y-2 border-b p-3"><h2 className="font-semibold">{session.title}</h2><div className="flex flex-wrap gap-2"><Badge variant="outline">{channel}</Badge><Badge variant="secondary">D.A.I.V.E.</Badge>{session.test&&<Badge variant="outline">TEST</Badge>}<span className="text-sm text-muted-foreground">Started {new Date(session.createdAt).toLocaleString()}</span></div>
      <p className="text-sm text-muted-foreground">Saved conversation · {q.data?.turns??session.turns} completed turns · {q.data?.conversationId?'Linked to CRM':'No lead submitted'}</p>
      {q.data?.conversationId&&<Button size="sm" variant="outline" asChild><Link to={scope==='c'?"/c/$dealershipId/conversations":"/d/$dealershipId/conversations"} params={{dealershipId}} search={{conversation:q.data.conversationId}}>Open CRM thread</Link></Button>}
    </header>
    {q.isError?<p role="alert" className="p-4 text-destructive">{q.error instanceof Error?q.error.message:'Session unavailable'}</p>:<div aria-label="Session transcript" aria-live="polite" className="flex max-h-[65vh] min-h-64 flex-col gap-3 overflow-y-auto p-4" onScroll={e=>{const el=e.currentTarget;following.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}}>
      {q.isPending&&<p>Loading saved conversation…</p>}
      {q.data?.messages.map((m,i)=><div key={i} className={`max-w-[90%] rounded-md p-3 text-sm ${m.role==='dave'?'ml-auto border bg-accent':'bg-muted'}`}><p className="mb-1 text-xs font-semibold">{m.role==='dave'?'D.A.I.V.E.':'Shopper'}{m.role==='customer'?` · ${m.input==='unknown'?'Input unknown':m.input==='voice'?'Voice':m.input==='text'?'Text':'Vehicle selection'}`:''}</p><p className="whitespace-pre-wrap break-words">{stripSelectionTag(m.body)}</p></div>)}
      {q.data&&!q.data.messages.length&&<p className="text-muted-foreground">No saved messages yet.</p>}<div ref={end}/>
    </div>}
    <footer className="border-t p-3 text-xs text-muted-foreground">Read-only saved turns; live speech may be interrupted or not heard. Individual message times and older input modes are unavailable. No reply or follow-up is sent from this view.</footer>
  </section>;
}