import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Send, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { staffDirectory, staffInbox, staffMessages, type StaffThread } from '@/lib/staff-chat/client';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export function StaffChat({ dealershipId, me, manager, selected, onSelect }: { dealershipId: string; me: string; manager: boolean; selected?: string | undefined; onSelect: (id?: string) => void }) {
 const qc = useQueryClient(); const inbox = useQuery(staffInbox(dealershipId)); const directory = useQuery(staffDirectory(dealershipId));
 const [recipient, setRecipient] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
 const thread = inbox.data?.find(t => t.id === selected);
 async function start() { setBusy(true); setError(''); try { const { data, error: failure } = await supabase.rpc('staff_start_direct', { _d: dealershipId, _recipient: recipient, _request: crypto.randomUUID() }); if(failure) throw failure; await qc.invalidateQueries({queryKey:['staff-inbox',dealershipId]}); if(data) onSelect(data); } catch(e) { setError((e as {message?:string}).message ?? 'Could not open conversation.'); } finally {setBusy(false);} }
 return <div className="mx-auto max-w-6xl space-y-4 pb-24">
  <header><h1 className="font-display text-2xl font-bold">Internal Chat</h1></header>
  {(error || inbox.error || directory.error) && <p role="alert" className="text-sm text-destructive">{error || inbox.error?.message || directory.error?.message}</p>}
  <div className="grid min-w-0 gap-5 md:grid-cols-[260px_minmax(0,1fr)]">
   <aside className={selected ? 'hidden min-w-0 space-y-3 md:block' : 'min-w-0 space-y-3'}>
    <Label htmlFor="chat-recipient">Message a colleague</Label><select id="chat-recipient" className="min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-sm" value={recipient} onChange={e=>setRecipient(e.target.value)}><option value="">Select recipient</option>{directory.data?.filter(p=>p.user_id!==me).map(p=><option key={p.user_id} value={p.user_id}>{p.name}{p.manager ? ' · Management' : ''}</option>)}</select>
    <Button variant="outline" disabled={!recipient || busy} onClick={start}><MessageSquare className="size-4" />Open conversation</Button>
    {inbox.isPending && <p role="status">Loading conversations…</p>}
    {inbox.data?.length===0 && <p className="text-sm text-muted-foreground">No conversations yet.</p>}
    <ul className="divide-y">{inbox.data?.map(t=><li key={t.id}><Button variant="ghost" className="h-auto min-h-14 w-full justify-start whitespace-normal text-left" aria-pressed={selected===t.id} onClick={()=>onSelect(t.id)}><span className="min-w-0"><span className="block font-semibold">{t.kind==='meeting' ? 'Sales meeting · '+t.location : t.people.filter(p=>p.id!==me).map(p=>p.name).join(', ')}</span><span className="block text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()}{t.unread>0 ? ` · ${t.unread} unread` : ''}</span></span></Button></li>)}</ul>
   </aside>
   <section data-crm-surface="panel" className={!selected ? 'hidden md:block' : 'min-w-0 border-t pt-3'}>
    {selected && <Button variant="ghost" onClick={()=>onSelect()} className="mb-3 md:hidden"><ArrowLeft className="size-4" />Conversations</Button>}
    {thread ? <Thread key={thread.id} thread={thread} me={me} dealer={dealershipId} /> : <p role="status" className="text-sm text-muted-foreground">{selected ? inbox.isPending ? 'Loading conversation…' : 'Conversation unavailable or access was revoked.' : 'Select a conversation.'}</p>}
   </section>
  </div>
 </div>;
}

function Thread({ thread, me, dealer }: { thread: StaffThread; me: string; dealer: string }) {
 const qc=useQueryClient(); const messages=useQuery(staffMessages(thread.id)); const [body,setBody]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [request,setRequest]=useState(''); const [older,setOlder]=useState<NonNullable<typeof messages.data>>([]); const [more,setMore]=useState(true);
 const all=[...older,...(messages.data??[])].filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i);
 useEffect(()=>{const channel=supabase.channel(`staff-chat-${thread.id}-${crypto.randomUUID()}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'staff_messages',filter:`thread_id=eq.${thread.id}`},()=>{qc.invalidateQueries({queryKey:['staff-messages',thread.id]});qc.invalidateQueries({queryKey:['staff-inbox',dealer]});qc.invalidateQueries({queryKey:['alerts',dealer]});}).subscribe(); return ()=>{supabase.removeChannel(channel);};},[thread.id,dealer,qc]);
 const through=messages.data?.at(-1)?.seq ?? 0;
 useEffect(()=>{let alive=true; async function mark(){const {error:failure}=await supabase.rpc('staff_read_thread',{_thread:thread.id,_through:through}); if(failure){if(alive)setError(failure.message);}else{qc.invalidateQueries({queryKey:['staff-inbox',dealer]});qc.invalidateQueries({queryKey:['alerts',dealer]});}} if(messages.isSuccess) void mark();return ()=>{alive=false;};},[thread.id,through,messages.isSuccess,dealer,qc]);
 async function loadOlder(){const before=all[0]?.seq;if(!before)return;setBusy(true);const {data,error:failure}=await supabase.from('staff_messages').select('id,seq,sender_id,body,created_at').eq('thread_id',thread.id).lt('seq',before).order('seq',{ascending:false}).limit(100);if(failure)setError(failure.message);else{setOlder(p=>[...(data??[]).reverse(),...p]);setMore((data?.length??0)===100);}setBusy(false);}
 async function send(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const key=request||crypto.randomUUID();setRequest(key);const {error:failure}=await supabase.rpc('staff_send_message',{_thread:thread.id,_body:body,_request:key});if(failure)throw failure;setBody('');setRequest('');await qc.invalidateQueries({queryKey:['staff-messages',thread.id]});qc.invalidateQueries({queryKey:['staff-inbox',dealer]});}catch(e){setError((e as {message?:string}).message??'Message was not sent. Retry.');}finally{setBusy(false);}}
 return <div className="min-w-0 space-y-3">
  <h2 className="font-display text-lg font-semibold">{thread.kind==='meeting' ? 'Sales meeting · '+thread.location : thread.people.filter(p=>p.id!==me).map(p=>p.name).join(', ')}</h2>
  {thread.kind==='meeting' && <p className="text-sm text-muted-foreground">Called by {thread.people.find(p=>p.id===thread.created_by)?.name ?? 'Management'} · {new Date(thread.created_at).toLocaleString()}{thread.note ? ' · '+thread.note : ''}</p>}
  {(error || messages.error) && <p role="alert" className="text-sm text-destructive">{error || messages.error?.message}</p>}
  {messages.isPending && <p role="status">Loading messages…</p>}
  {more && (messages.data?.length??0)>=100 && <Button variant="outline" size="sm" disabled={busy} onClick={loadOlder}>Earlier messages</Button>}
  <ol aria-label="Conversation history" className="max-h-[55vh] min-h-32 overflow-y-auto divide-y">{all.map(m=><li key={m.id} className="py-3"><p className="text-xs font-semibold text-muted-foreground">{m.sender_id===me ? 'You' : thread.people.find(p=>p.id===m.sender_id)?.name ?? 'Team member'} · {new Date(m.created_at).toLocaleString()}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.body}</p></li>)}</ol>
  {(thread.kind==='direct' || thread.location==='Internal Chat') && <form onSubmit={send} className="space-y-2"><Label htmlFor="staff-message">Message</Label><textarea id="staff-message" className="min-h-24 w-full rounded-md border bg-background p-3 text-base" maxLength={2000} value={body} disabled={busy} onChange={e=>{setBody(e.target.value);setRequest('');}}/><Button type="submit" disabled={busy || !body.trim()}><Send className="size-4" />{busy ? 'Sending…' : 'Send message'}</Button></form>}
 </div>;
}