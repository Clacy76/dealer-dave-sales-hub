import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {websiteChatAnalytics} from '@/lib/analytics/website-chat.functions';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Link} from '@tanstack/react-router';
import {Button} from '@/components/ui/button';

const iso=(d:Date)=>d.toISOString().slice(0,10);
export function WebsiteChatAnalytics({scope,dealershipId}:{scope:'platform'|'dealer';dealershipId?:string}){
  const fn=useServerFn(websiteChatAnalytics);
  const [from,setFrom]=useState(()=>iso(new Date(Date.now()-29*864e5)));const [to,setTo]=useState(()=>iso(new Date()));
  const [dealer,setDealer]=useState(dealershipId??'');
  const q=useQuery({queryKey:['website-chat-analytics',scope,dealer,from,to],queryFn:()=>fn({data:{scope,dealershipId:dealer||null,from,to}})});
  const t=q.data?.total;
  const stat=(label:string,v:number|undefined,hint?:string)=><div className="rounded-md border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{v??'—'}</p>{hint&&<p className="text-xs text-muted-foreground">{hint}</p>}</div>;
  return <div className="space-y-5">
    {dealer&&<Button asChild variant="outline"><Link to="/d/$dealershipId/conversations" params={{dealershipId:dealer}} search={{}}>Open D.A.I.V.E. sessions</Link></Button>}
    <div className="flex flex-wrap items-end gap-3">
      {scope==='platform'&&<div><Label htmlFor="wca-dealer">Dealership</Label><select id="wca-dealer" className="block h-10 rounded-md border bg-background px-3 text-sm" value={dealer} onChange={e=>setDealer(e.target.value)}><option value="">All dealerships</option>{q.data?.dealers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>}
      <div><Label htmlFor="wca-from">From</Label><Input id="wca-from" type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></div>
      <div><Label htmlFor="wca-to">To</Label><Input id="wca-to" type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></div>
    </div>
    {q.isError&&<p role="alert" className="rounded-md border border-destructive p-3 text-sm">{q.error instanceof Error?q.error.message:'Analytics unavailable'}</p>}
    {q.isLoading&&<p className="text-sm text-muted-foreground">Loading chat analytics…</p>}
    {t&&<>
      <div className="rounded-md border bg-card p-4 text-sm"><p className="font-semibold">Website chat opens</p>{q.data?.opens.active?<><p className="text-2xl font-bold">{q.data.opens.opens}</p><p className="text-xs text-muted-foreground">Times the website chat button was opened (once per page visit), before any email step. {q.data.opens.withVehicle} were on a vehicle page. Separate from chat sessions.</p></>:<p className="text-muted-foreground">Not active yet. Counting starts when this is switched on; there is no earlier data.</p>}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stat('Chat sessions',t.sessions,'Includes chats that never became leads')}
        {stat('Turns',t.turns)}
        {stat('Sent to team (handoff)',t.handoffs)}
        {stat('No lead',t.nonLead)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border bg-card p-4 text-sm"><p className="font-semibold">Where chats started</p><p>Website {t.channel.website} · QR {t.channel.qr} · Unknown {t.channel.unknown}</p><p className="text-xs text-muted-foreground">Older chats are Unknown: the website and the printed QR code shared one link before tracking began.</p></div>
        <div className="rounded-md border bg-card p-4 text-sm"><p className="font-semibold">Shopper messages</p><p>Voice {t.customerTurns.voice} · Typed {t.customerTurns.text} · Vehicle taps {t.customerTurns.select} · Unknown {t.customerTurns.unknown}</p><p className="text-xs text-muted-foreground">Counted from the actual input used; older messages are Unknown.</p></div>
      </div>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><thead className="bg-muted text-left"><tr>{scope==='platform'&&<th className="p-2">Dealership</th>}<th className="p-2">Source</th><th className="p-2">Sessions</th><th className="p-2">Turns</th><th className="p-2">Handoffs</th><th className="p-2">Website / QR / Unknown</th><th className="p-2">Voice / Typed</th></tr></thead>
      <tbody>{q.data?.sources.map(s=><tr key={`${s.dealershipId}-${s.source}`} className="border-t">{scope==='platform'&&<td className="p-2">{s.dealership}</td>}<td className="p-2">{s.source}{s.campaign?` (${s.campaign})`:''}</td><td className="p-2">{s.sessions}</td><td className="p-2">{s.turns}</td><td className="p-2">{s.handoffs}</td><td className="p-2">{s.channel.website} / {s.channel.qr} / {s.channel.unknown}</td><td className="p-2">{s.customerTurns.voice} / {s.customerTurns.text}</td></tr>)}
      {!q.data?.sources.length&&<tr><td className="p-3 text-muted-foreground" colSpan={7}>No chats in this period.</td></tr>}</tbody></table></div>
      {q.data?.capped&&<p className="text-xs text-muted-foreground">Showing the most recent 5,000 sessions; narrow the dates for full totals.</p>}
    </>}
  </div>;
}
