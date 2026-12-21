import { Link } from "@tanstack/react-router";
import {useServerFn} from '@tanstack/react-start';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { useAssistantFocus, AskAssistantButton } from "@/components/assistant/AssistantDock";
import { HandoffControls } from "@/components/crm/HandoffControls";
import { PRESENCE_LABEL, ROUTING, lastVehicleSelection, presenceFor, stripSelectionTag, type Presence } from "@/lib/crm/handoff-presence";
import { CHANNELS, conversationsQuery, customerName, label, messagesQuery } from "@/lib/crm/queries";
import {shopperSessionList} from '@/lib/crm/shopper-sessions.functions';
import {sessionActivity} from '@/lib/crm/shopper-sessions';
import {ShopperSessionThread} from '@/components/crm/ShopperSessionThread';
import { orderedShopperSessions } from '@/lib/crm/session-navigation';
import { parseTradeUpSummary, type TradeUpSummary } from '@/lib/dave/trade-up';
import { TradeUpReviewCard } from '@/components/crm/TradeUpReviewCard';
import { AppraisalDeskCard } from '@/components/crm/AppraisalDeskCard';
import { parseAppraisalRequest, type AppraisalRequest } from '@/lib/dave/appraisal';

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const KIND_STYLE: Record<string, string> = {
  customer: "bg-muted", staff: "bg-primary/10 ml-auto", dave: "bg-accent ml-auto", note: "bg-secondary border border-dashed", system: "text-center text-xs text-muted-foreground mx-auto",
};

type ConversationSearch = { conversation?: string | undefined; shopperSession?: string | undefined; sessionKind?: "vehicle" | "website" | undefined };

export function ConversationsPage({ dealershipId, search, scope = "d" }: { dealershipId: string; search: ConversationSearch; scope?: "c" | "d" }) {
  const { user } = useWorkspace(dealershipId);
  const { conversation, shopperSession, sessionKind } = search;
  const qc = useQueryClient();
  const convs = useQuery(conversationsQuery(dealershipId));
  const team = useQuery(teamQuery(dealershipId));
  const [filter, setFilter] = useState(conversation && !shopperSession ? "all" : "sessions");
  const readSessions=useServerFn(shopperSessionList);
  const sessions=useQuery({queryKey:['shopper-sessions',dealershipId],queryFn:()=>readSessions({data:{dealershipId}}),refetchInterval:5000,refetchIntervalInBackground:false,retry:false});
  const [sessionKey,setSessionKey]=useState<string|null>(shopperSession && sessionKind ? `${sessionKind}:${shopperSession}` : null);
  const counts=useRef(new Map<string,number>());
  const [observed,setObserved]=useState<Record<string,string>>({});
  useEffect(()=>{
    const updates:Record<string,string>={};
    for(const s of sessions.data?.sessions??[]){const key=`${s.kind}:${s.id}`;const previous=counts.current.get(key);if(previous!==undefined&&s.turns>previous)updates[key]=new Date().toISOString();counts.current.set(key,s.turns);}
    if(Object.keys(updates).length)setObserved(old=>({...old,...updates}));
  },[sessions.data]);
  const sessionRows=orderedShopperSessions(sessions.isError?[]:sessions.data?.sessions??[],observed,Date.now());
  const recentSessions=sessionRows.filter(s=>sessionActivity(s,observed[`${s.kind}:${s.id}`]??null,Date.now()).recent);
  useEffect(()=>{if(sessionKey===null&&sessionRows[0])setSessionKey(`${sessionRows[0].kind}:${sessionRows[0].id}`);},[sessionRows,sessionKey]);
  const currentSession=sessionRows.find(s=>`${s.kind}:${s.id}`===sessionKey)??(sessionKey===null?sessionRows[0]??null:null);
  const [where, setWhere] = useState<"" | Presence>("");
  const [selected, setSelected] = useState<string | null>(conversation ?? null);
  useEffect(() => { if (shopperSession && sessionKind) {setSessionKey(`${sessionKind}:${shopperSession}`);setFilter('sessions');} else if (conversation) {setSelected(conversation);setFilter('all');} }, [conversation,shopperSession,sessionKind]);
  const ids = (convs.data ?? []).slice(0, 200).map((c) => c.id);
  const meta = useQuery({
    queryKey: ["conversation-presence", dealershipId, ids.join(",")], enabled: ids.length > 0,
    queryFn: async () => {
      const [chats, msgs] = await Promise.all([
        supabase.from("dave_qr_chats").select("conversation_id, facts").eq("dealership_id", dealershipId).in("conversation_id", ids),
        supabase.from("conversation_messages").select("conversation_id, body").eq("dealership_id", dealershipId).eq("kind", "customer").in("conversation_id", ids).limit(2000),
      ]);
      const m = new Map<string, { entry?: unknown; stated?: unknown; texts: string[]; tradeUp?: TradeUpSummary | null; appraisal?: AppraisalRequest | null }>();
      for (const c of chats.data ?? []) { if (!c.conversation_id) continue; const sub = ((c.facts ?? {}) as Record<string, unknown>)["submission"] as Record<string, unknown> | undefined; m.set(c.conversation_id, { entry: sub?.["entry"], stated: sub?.["presence"], texts: [], tradeUp: parseTradeUpSummary(sub?.["tradeUp"]), appraisal: parseAppraisalRequest(sub?.["appraisal"]) }); }
      for (const x of msgs.data ?? []) { const e = m.get(x.conversation_id) ?? { texts: [] }; e.texts.push(x.body); m.set(x.conversation_id, e); }
      return m;
    },
  });
  const presenceOf = (c: { id: string; channel: string }): Presence => { const e = meta.data?.get(c.id); return presenceFor({ channel: c.channel, entry: e?.entry, stated: e?.stated, customerTexts: e?.texts ?? [] }); };
  const needsHandoff = (c: { handoff_status: string }) => c.handoff_status === "requested" || c.handoff_status === "claimed";
  const list = (convs.data ?? []).filter((c) => filter === "all" || (filter === "handoff" ? needsHandoff(c) : c.status === filter) || (filter === "mine" && c.assigned_to === user.id)).filter((c) => !where || presenceOf(c) === where);
  const current = (convs.data ?? []).find((c) => c.id === selected) ?? null;
  useAssistantFocus(filter!=='sessions'&&current ? { type: "conversation", id: current.id, label: "Selected conversation" } : null);
  const people = (team.data ?? []).filter((m) => m.active);

  async function patch(p: { status?: string; assigned_to?: string | null; handler?: string }) {
    if (!current) return;
    const { error } = await supabase.from("conversations").update(p).eq("id", current.id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["conversations", dealershipId] });
    qc.invalidateQueries({ queryKey: ["messages", current.id] });
  }

  return (
    <>
      <PageHeader title="Conversations" description="Every customer conversation, its full history and who is handling it." />
      <Alert className="mb-4"><AlertDescription>
        Texting and email are not connected. D.A.V.E. sessions show saved shopper turns before lead submission. Nothing is sent to the customer from this page.
      </AlertDescription></Alert>
      <section aria-label="Active D.A.V.E. shoppers" className="mb-4 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-lg font-semibold">Active D.A.V.E. shoppers <Badge variant="secondary">{recentSessions.length}</Badge></h2><Button variant="outline" size="sm" onClick={()=>setFilter('sessions')}>View shopper sessions</Button></div>
        <div className="mt-3 flex flex-wrap gap-2">{recentSessions.slice(0,6).map(s=><Button key={`${s.kind}:${s.id}`} variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal text-left" onClick={()=>{setSessionKey(`${s.kind}:${s.id}`);setFilter('sessions');}}>{s.title} · {s.turns} turns</Button>)}</div>
        {!recentSessions.length&&<p className="mt-2 text-sm text-muted-foreground">No recently observed shopper turns. Saved sessions and historical conversations remain below.</p>}
      </section>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="rounded-lg border bg-card">
          <div className="flex flex-wrap gap-1 border-b p-2">
            <Button size="sm" variant={filter==='sessions'?'default':'ghost'} onClick={()=>setFilter('sessions')}>D.A.V.E. sessions ({sessionRows.length})</Button>
            {["handoff", "open", "waiting", "closed", "mine", "all"].map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "default" : "ghost"} onClick={() => setFilter(f)}>{f === "handoff" ? `Needs handoff (${(convs.data ?? []).filter(needsHandoff).length})` : label(f)}</Button>
            ))}
          </div>
          {filter==='sessions'?<div className="border-b p-2 text-xs text-muted-foreground">{sessions.isFetching?'Checking saved activity…':'Saved sessions'}{sessions.data?.capped?' · Latest 200 per source':''}</div>:<div className="border-b p-2"><select aria-label="Shopper location" value={where} onChange={(e) => setWhere(e.target.value as "" | Presence)} className={`${sel} w-full`}><option value="">All locations</option>{(Object.keys(PRESENCE_LABEL) as Presence[]).map((k) => <option key={k} value={k}>{PRESENCE_LABEL[k]}</option>)}</select></div>}
          {filter==='sessions'?<ul aria-label="D.A.V.E. sessions" className="max-h-[70vh] overflow-y-auto">
            {sessionRows.map(s=>{const key=`${s.kind}:${s.id}`;const activity=sessionActivity(s,observed[key]??null,Date.now());return <li key={key}><Button variant="ghost" className={`h-auto w-full justify-start whitespace-normal rounded-none border-b p-3 text-left ${currentSession?.id===s.id&&currentSession.kind===s.kind?'bg-muted':''}`} onClick={()=>setSessionKey(key)}><span className="min-w-0 space-y-1"><span className="block font-medium">{s.title}</span><span className="block text-xs text-muted-foreground">{s.kind==='vehicle'?'Vehicle QR · input unknown':'Website / showroom · source in transcript'} · {s.turns} turns {s.test?'· TEST':''}</span><span className="block text-xs">{activity.recent?'Recent activity':s.expired?'Expired session':'Activity unknown'} · {activity.lastAt?`${activity.observed?'Observed':'Last active'} ${new Date(activity.lastAt).toLocaleString()}`:`Started ${new Date(s.createdAt).toLocaleString()} · Last active unavailable`}</span><span className="block text-xs text-muted-foreground">{s.conversationId?'Linked to CRM':'No lead submitted'} · {s.id.slice(0,8)}</span></span></Button></li>;})}
            {sessions.isError&&<li role="alert" className="p-3 text-sm text-destructive">{sessions.error instanceof Error?sessions.error.message:'Sessions unavailable'}</li>}
            {!sessionRows.length&&!sessions.isError&&<li className="p-6 text-sm text-muted-foreground">{sessions.isPending?'Loading sessions…':'No saved sessions available in your dealership scope.'}</li>}
          </ul>:<ul className="max-h-[70vh] overflow-y-auto">
            {list.map((c) => (
              <li key={c.id}>
                <button onClick={() => setSelected(c.id)} className={`w-full border-b p-3 text-left hover:bg-muted/50 ${selected === c.id ? "bg-muted" : ""}`}>
                  <div className="flex justify-between gap-2"><span className="font-medium">{customerName(c.customer)}</span><span className="text-xs text-muted-foreground">{new Date(c.last_message_at).toLocaleDateString()}</span></div>
                  <div className="mt-1 flex gap-1 text-xs"><Badge variant="outline">{CHANNELS[c.channel]}</Badge>{c.handler === "dave" && <Badge variant="secondary">D.A.V.E.</Badge>}<PresenceBadge p={presenceOf(c)} />{c.handoff_status === "requested" && <Badge variant="destructive">Needs handoff</Badge>}</div>
                </button>
              </li>
            ))}
            {!list.length && <li className="p-6 text-center text-sm text-muted-foreground">{convs.isLoading ? "Loading…" : filter === "handoff" ? "No shoppers are waiting for a person." : "No conversations here. Adding a lead starts one."}</li>}
          </ul>}
        </div>
        {filter==='sessions'?(currentSession?<ShopperSessionThread key={`${dealershipId}:${currentSession.kind}:${currentSession.id}`} session={currentSession} dealershipId={dealershipId} scope={scope}/>:<div className="grid place-items-center rounded-lg border bg-card p-10 text-muted-foreground">{shopperSession&&sessions.isSuccess?'This session is not available in your dealership scope.':'Choose a saved session.'}</div>):current ? (
          <div className="min-w-0 space-y-3">
            {(() => { const t = meta.data?.get(current.id)?.tradeUp; return t ? <TradeUpReviewCard summary={t} /> : null; })()}
            {(() => { const a = meta.data?.get(current.id)?.appraisal; return a ? <AppraisalDeskCard key={current.id} request={a} conversationId={current.id} dealershipId={dealershipId} userId={user.id} people={people.map((m) => ({ user_id: m.user_id, name: m.profile?.full_name || m.profile?.email || "Teammate" }))} /> : null; })()}
            <Thread key={current.id} presence={presenceOf(current)} customerTexts={meta.data?.get(current.id)?.texts ?? []} conv={current} userId={user.id} dealershipId={dealershipId} people={people} onPatch={patch} />
          </div>
        ) : (
          <div className="grid place-items-center rounded-lg border bg-card p-10 text-muted-foreground">{conversation && conversation === selected && convs.isSuccess ? "This conversation isn’t available in this dealership." : "Choose a conversation."}</div>
        )}
      </div>
    </>
  );
}

type Conv = Awaited<ReturnType<NonNullable<ReturnType<typeof conversationsQuery>["queryFn"]>>>[number];

function Thread({ conv, presence, customerTexts, userId, dealershipId, people, onPatch }: {
  conv: Conv; presence: Presence; customerTexts: string[]; userId: string; dealershipId: string;
  people: { id: string; user_id: string; profile: { full_name: string | null; email: string | null } | undefined }[];
  onPatch: (p: { status?: string; assigned_to?: string | null; handler?: string }) => Promise<void>;
}) {
  const qc = useQueryClient();
  const msgs = useQuery(messagesQuery(conv.id));
  useEffect(() => {
    void supabase.from("conversation_reads").upsert({ user_id: userId, conversation_id: conv.id, last_read_at: new Date().toISOString() });
  }, [conv.id, conv.last_message_at, userId]);
  async function requestHandoff() {
    const reason = window.prompt("Why does a salesperson need to take this? (optional)") ?? "";
    const { error } = await supabase.from("conversations").update({ handoff_status: "requested", handoff_reason: reason.trim().slice(0, 500) || null }).eq("id", conv.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Handoff requested. It's now in every salesperson's queue with a 15-minute target.");
    qc.invalidateQueries({ queryKey: ["conversations", dealershipId] }); qc.invalidateQueries({ queryKey: ["messages", conv.id] });
  }
  const pick = lastVehicleSelection(customerTexts);
  const vehicleId = (conv.customer as { vehicle_id?: string | null } | null)?.vehicle_id ?? null;
  const vehicle = useQuery({
    queryKey: ["handoff-vehicle", dealershipId, pick, vehicleId], enabled: Boolean(pick || vehicleId),
    queryFn: async () => { if(!pick&&!vehicleId)return null;const q = supabase.from("vehicles").select("id, year, make, model, trim_level, stock_number, price").eq("dealership_id", dealershipId); const { data } = await (pick ? q.eq("public_token", pick) : q.eq("id", vehicleId??'')).maybeSingle(); return data; },
  });
  const [taking, setTaking] = useState(false);
  async function takeOver() {
    setTaking(true);
    const { error } = conv.handoff_status === "requested" ? await supabase.rpc("claim_handoff", { _conversation_id: conv.id }) : await supabase.from("conversations").update({ handler: "staff" }).eq("id", conv.id);
    setTaking(false);
    if (error) { toast.error(error.message); return; }
    toast.success("You've taken over this shopper. D.A.V.E. has stepped back.");
    qc.invalidateQueries({ queryKey: ["conversations", dealershipId] }); qc.invalidateQueries({ queryKey: ["messages", conv.id] });
  }
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"staff" | "customer" | "note">("staff");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!body.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("conversation_messages").insert({ dealership_id: dealershipId, conversation_id: conv.id, kind, body: body.trim(), author_id: userId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setBody("");
    qc.invalidateQueries({ queryKey: ["messages", conv.id] });
    qc.invalidateQueries({ queryKey: ["conversations", dealershipId] });
  }
  const author = (id: string | null) => { const p = people.find((m) => m.user_id === id)?.profile; return p?.full_name || p?.email || "Staff"; };

  return (
    <div className="flex flex-col rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="mr-auto">
          <div className="font-semibold">{customerName(conv.customer)}</div>
          <div className="text-xs text-muted-foreground">{conv.customer?.phone || conv.customer?.email || "No contact details"} · {CHANNELS[conv.channel]}</div>
        </div>
        <select aria-label="Conversation status" value={conv.status} onChange={(e) => onPatch({ status: e.target.value })} className={sel}>
          {["open", "waiting", "closed"].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <select aria-label="Assigned to" value={conv.assigned_to ?? ""} onChange={(e) => onPatch({ assigned_to: e.target.value || null })} className={sel}>
          <option value="">Unassigned</option>{people.map((m) => <option key={m.id} value={m.user_id}>{m.profile?.full_name || m.profile?.email || "Teammate"}</option>)}
        </select>
        {(conv.handoff_status === "none" || conv.handoff_status === "acknowledged") && <Button size="sm" variant="outline" onClick={requestHandoff}>Request salesperson</Button>}
        {conv.handoff_status !== "none" && <Badge variant="secondary">Handoff: {label(conv.handoff_status)}</Badge>}
        {conv.handoff_status === "requested" && <HandoffControls dealershipId={conv.dealership_id} customerId={conv.customer_id} label="Accept handoff" />}
        {conv.handler === "dave" || conv.handoff_status === "requested"
          ? <Button size="sm" disabled={taking} onClick={takeOver}>{taking ? "Taking over…" : "Take over"}</Button>
          : <Button size="sm" variant="outline" onClick={() => onPatch({ handler: "dave" })} title="D.A.V.E. replies are not switched on yet; this only records the handoff.">Hand back to D.A.V.E.</Button>}
      </div>
      <div className="space-y-2 border-b p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2"><PresenceBadge p={presence} /><span className="text-muted-foreground">Entry: {CHANNELS[conv.channel]}</span></div>
        <p role="note" className="rounded-md bg-muted p-2">{ROUTING[presence]}</p>
        {vehicle.data ? <p><span className="font-semibold">Chosen vehicle:</span> {[vehicle.data.year, vehicle.data.make, vehicle.data.model, vehicle.data.trim_level].filter(Boolean).join(" ")}{vehicle.data.stock_number ? ` · Stock ${vehicle.data.stock_number}` : ""}{vehicle.data.price != null ? ` · $${Number(vehicle.data.price).toLocaleString()}` : ""}</p> : <p className="text-muted-foreground">No vehicle chosen in this conversation.</p>}
      </div>
      <div className="flex max-h-[55vh] min-h-64 flex-col gap-2 overflow-y-auto p-4">
        {(msgs.data ?? []).map((m) => (
          <div key={m.id} className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${KIND_STYLE[m.kind]}`}>
            {m.kind !== "system" && <div className="mb-0.5 text-[11px] font-medium text-muted-foreground">
              {m.kind === "customer" ? "Customer (logged)" : m.kind === "note" ? `Internal note · ${author(m.author_id)}` : m.kind === "dave" ? "D.A.V.E." : author(m.author_id)} · {new Date(m.created_at).toLocaleString()}
            </div>}
            <div className="whitespace-pre-wrap">{stripSelectionTag(m.body)}</div>
          </div>
        ))}
        {!msgs.data?.length && <p className="m-auto text-sm text-muted-foreground">No messages yet.</p>}
      </div>
      <div className="space-y-2 border-t p-3">
        <div className="flex gap-1" role="radiogroup" aria-label="Message type">
          {([["staff", "Our reply (logged)"], ["customer", "Customer said"], ["note", "Internal note"]] as const).map(([k, l]) => (
            <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)} role="radio" aria-checked={kind === k}>{l}</Button>
          ))}
        </div>
        <Textarea aria-label="Message" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={3}
          placeholder={kind === "note" ? "Only your team sees internal notes." : "Record what was said. This does not send a text or email."} />
        <div className="flex justify-end"><Button onClick={send} disabled={busy || !body.trim()}>{kind === "note" ? "Add note" : "Log message"}</Button></div>
      </div>
    </div>
  );
}

const PRESENCE_STYLE: Record<Presence, string> = { on_lot: "border-success text-success", online: "border-primary text-primary", unconfirmed: "border-muted-foreground text-muted-foreground" };
function PresenceBadge({ p }: { p: Presence }) { return <Badge variant="outline" className={PRESENCE_STYLE[p]}>{PRESENCE_LABEL[p]}</Badge>; }
