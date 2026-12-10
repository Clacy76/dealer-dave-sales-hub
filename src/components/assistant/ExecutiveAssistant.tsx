import { useEffect, useRef, useState } from "react";
import { isDealerManager } from "@/lib/team/roles";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, Send, Sparkles, Bell, RefreshCw, Mic, Square, Expand, GraduationCap, Bot, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { SpotlightPhoto } from "@/components/inventory/SpotlightPhoto";
import { spotlightPhotoCandidates } from "@/lib/inventory/spotlight-photo";
import { executiveRead } from "@/lib/agents/executive.functions";
import { EXECUTIVE_TOOLS, factualAd, resolveVehicles, type InventoryFact } from "@/lib/agents/executive";
import { useOpenExecutiveAssistant, useAssistantName } from "./AssistantDock";
import { useLiveVoice, type LiveEvent } from "@/components/dave/use-live-voice";
import { ACADEMY_LAUNCH_URL } from "@/lib/academy/launch";
import { assistantChat } from "@/lib/agents/assistant.functions";
import { useAttention } from "./useAttention";
import { AttentionList } from "./AttentionList";
import { TeamOnboardingPanel } from "./TeamOnboardingPanel";
import portrait from "@/assets/ai-portrait-closer.jpg";
import { BookAppointmentForm } from "@/components/calendar/BookAppointmentForm";

type Result = Awaited<ReturnType<typeof executiveRead>>;
export function ExecutiveAssistant({ dealershipId, roles, openRequest = 0 }: { dealershipId: string; roles: string[]; openRequest?: number }) {
  const manager = isDealerManager(roles);
  const read = useServerFn(executiveRead);
  const open = useOpenExecutiveAssistant();
  const name = useAssistantName();
  const [message, setMessage] = useState("");

  const [expanded, setExpanded] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const minimize = () => { setExpanded(false); launcherRef.current?.focus(); };
  useEffect(() => { if (expanded) closeRef.current?.focus(); }, [expanded]);
  const [reply, setReply] = useState("");
  const [turns, setTurns] = useState<{ role: "you" | "assistant"; text: string }[]>([]);
  const say = (role: "you" | "assistant", text: string) => setTurns(t => [...t, { role, text }].slice(-40));
  const [threadId, setThreadId] = useState<string>();
  const chat = useServerFn(assistantChat);
  const [request, setRequest] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [lead, setLead] = useState({ first: "", last: "", email: "", phone: "" });
  const [reviewLead, setReviewLead] = useState(false);
  const attention = useAttention(dealershipId);
  const priorities = attention.data?.items ?? [];
  const [showAttention, setShowAttention] = useState(false);
  const tier = priorities[0]?.tier;
  const greet = () => setTurns(t => t.length ? t : [{ role: "assistant", text: priorities.length ? `Hi, I'm ${name === "Your Assistant" ? "your assistant" : name}. You have ${priorities.length}${attention.data?.limited ? "+" : ""} unresolved item${priorities.length === 1 ? "" : "s"}. Tap the priority button to see them, or ask me anything.` : `Hi, I'm ${name === "Your Assistant" ? "your assistant" : name}. Nothing's waiting on you right now. What can I help you with?` }]);
  useEffect(() => { if (openRequest > 0) { setExpanded(true); greet(); } }, [openRequest]);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [caption, setCaption] = useState("");
  useEffect(() => { setVoiceSupported(typeof navigator.mediaDevices?.getUserMedia === "function" && typeof window.RTCPeerConnection === "function"); }, []);
  const onVoiceEvent = (event: LiveEvent) => {
    if(event.type === "session.input_transcript.delta" || event.type === "session.output_transcript.delta") {
      if(typeof event["delta"] === "string") setCaption(previous => (previous + event["delta"]).slice(-600));
    }
    if(event.type === "app.delegation.pending") setCaption("Checking your authorized workspace…");
    if(event.type === "app.assistant.answer" && typeof event["text"] === "string") { setCaption(event["text"]); say("assistant",event["text"]); }
    if(event.type === "app.assistant.result" && event["result"] && typeof event["result"] === "object" && "tool" in event["result"]) {
      setResult(event["result"] as Result); setExpanded(true);
    }
  };
  const call = useLiveVoice({ url: "/api/assistant-live", prepareStart: async () => {
    const {data,error}=await supabase.auth.getSession();
    if(error || !data.session) throw new Error("Sign in to start a conversation.");
    return {accessToken:data.session.access_token,dealershipId};
  }, onEvent: onVoiceEvent });
  const active = call.status === "connecting" || call.status === "connected";
  const startVoice = () => { setCaption(""); call.start(); };
  const voiceControl = <div className="space-y-2">
    <Button type="button" className="min-h-11 w-full gap-2" variant={active ? "destructive" : "default"} disabled={!voiceSupported || call.status === "stopping"} onClick={active ? call.stop : startVoice} aria-label={active ? "End conversation" : "Start voice conversation"} aria-pressed={active}>{active ? <Square className="size-4"/> : <Mic className="size-4"/>}{active ? "End conversation" : call.status === "stopping" ? "Ending conversation…" : "Start conversation"}</Button>
    <p className="text-xs text-muted-foreground" role="status">{active ? call.status === "connecting" ? "Waiting for microphone permission / connecting…" : "Microphone on · Conversation active" : "Microphone off · Start consents to live microphone audio processing."}</p>
    {call.playbackBlocked && <Button variant="outline" onClick={call.resumePlayback}>Enable voice playback</Button>}
    {call.error && <p role="alert" className="text-xs text-destructive">{call.error} You can continue by text. Check microphone permission and your connection, then use Start conversation to retry.</p>}
    {!voiceSupported && <p className="text-xs text-muted-foreground">Live voice unavailable in this browser. Type to chat.</p>}
    {caption && <p aria-live="polite" className="max-h-24 overflow-y-auto text-sm">{caption}</p>}
  </div>;
  const showPriorities = () => { setShowAttention(priorities.length > 0); setExpanded(true); greet(); };
  async function send(text = message) {
    if (!text.trim() || busyRef.current || active) return;
    setShowAttention(false); setExpanded(true); setReply(""); greet(); say("you", text.trim());
    busyRef.current = true; setBusy(true); setError(""); setRequest(text); setPicked(null); setReviewLead(false); setResult(null);
    const start = new Date(); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1);
    try {
      const r = await read({ data: { dealershipId, message: text, dayStart: start.toISOString(), dayEnd: end.toISOString() } });
      if (r.tool === "unavailable") {
        const response = await chat({ data: { dealershipId, agent: "sales", threadId, focus: { type: "general" }, message: text.trim(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, now: new Date().toString() } });
        if ("error" in response && response.error) { setError(response.error); say("assistant", "Sorry, I couldn't answer that just now. Try again."); }
        else if ("threadId" in response) {
          setThreadId(response.threadId);
          const saved = await supabase.from("assistant_messages").select("body").eq("thread_id", response.threadId).eq("role", "assistant").order("created_at", { ascending: false }).limit(1);
          if (saved.error) throw saved.error;
          const body = saved.data?.[0]?.body ?? "Open full chat to review this response."; setReply(body); say("assistant", body);
        }
      } else { setResult(r); say("assistant", "Here's what I found in your workspace:"); }
      setMessage("");
    }
    catch { setError("Couldn't read your workspace. Retry without changing any customer data."); }
    finally { setBusy(false); busyRef.current = false; }
  }
  const matches = result ? resolveVehicles(request, result.vehicles) : [];
  const vehicle = result?.vehicles.find(v => v.id === picked) ?? (matches.length === 1 ? matches[0] : null);
  function vehiclePreview(v: InventoryFact & { vehicle_photos: Result["vehicles"][number]["vehicle_photos"] }) {
    const path = spotlightPhotoCandidates(v.vehicle_photos, dealershipId, v.id, result?.testInventory)[0]?.storage_path ?? null;
    const title = [v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ");
    return <div className="grid gap-4 sm:grid-cols-[220px_minmax(0,1fr)]"><SpotlightPhoto key={`${v.id}/${path}`} path={path} title={title} testInventory={result?.testInventory ?? false}/><div className="min-w-0"><p className="font-semibold">{title}</p><p className="text-xs text-muted-foreground">Stock {v.stock_number ?? "unavailable"} · {v.status}</p>{result?.tool === "marketing" ? <><p className="mt-3 whitespace-pre-wrap text-sm">{factualAd(v)}</p><p className="mt-3 text-xs text-muted-foreground">Facebook connection not verified · No publishing or outbound action.</p><Button asChild variant="outline" size="sm" className="mt-3"><Link to="/c/$dealershipId/marketing" params={{ dealershipId }}>Open marketing review<ArrowUpRight className="size-4"/></Link></Button></> : <Button asChild variant="outline" size="sm" className="mt-3"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: v.id }}>Open exact vehicle<ArrowUpRight className="size-4"/></Link></Button>}</div></div>;
  }
  const composer = <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
    <Textarea aria-label={`Message ${name}`} placeholder={`Ask ${name}…`} rows={2} maxLength={2000} value={message} disabled={active} onChange={e => setMessage(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} className="min-w-0 flex-1"/>
    <Button type="submit" disabled={busy || active || !message.trim()} aria-label={`Send to ${name}`} className="size-11 shrink-0 p-0"><Send className="size-4"/></Button>
  </form>;
  return <section aria-label="DealerIQ Executive Assistant" data-attention={tier ?? "none"} className="assistant-attention">
    <Button ref={launcherRef} title={`Open ${name}${active ? " · Microphone on" : ""}`} aria-label={`Open ${name}${active ? " · Microphone on" : ""}${priorities.length ? ` · ${priorities.length} unresolved` : ""}`} aria-expanded={expanded} aria-controls="dashboard-assistant-panel" onClick={() => { setExpanded(true); greet(); }} data-attention={tier ?? "none"} className={`assistant-attention-portrait fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 size-12 shrink-0 rounded-full p-0 shadow-lg ${expanded ? "invisible" : ""}`}><img src={portrait} width={48} height={48} alt="Illustrated assistant portrait" className="size-12 rounded-full object-cover"/>{active && <span className="absolute -left-1 -top-1 rounded-full bg-destructive p-1 text-destructive-foreground"><Mic className="size-3"/></span>}{priorities.length > 0 && <span className="assistant-attention-count absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold">{priorities.length}{attention.data?.limited ? "+" : ""}</span>}</Button>
    <audio ref={call.audioRef} aria-label="Assistant voice audio" />
    <div id="dashboard-assistant-panel" role="dialog" aria-label={name} hidden={!expanded} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); minimize(); } }} className={`crm-assistant-sheet fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 max-h-[min(640px,calc(100dvh-6rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-border bg-background text-foreground shadow-lg ${expanded ? "flex" : "hidden"}`}>
      <header className="ai-team-heading flex shrink-0 items-center gap-2 border-b px-3 py-2"><Bot className="size-5 shrink-0"/><h2 className="min-w-0 flex-1 break-words font-semibold">{name}</h2><Button variant="ghost" size="icon" aria-label="Expand assistant" onClick={() => { call.stop(); open?.(); minimize(); }}><Expand className="size-4"/></Button><Button ref={closeRef} variant="ghost" size="icon" aria-label="Minimize assistant" onClick={minimize}><X className="size-4"/></Button></header>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3">
      {voiceControl}
      {priorities.length > 0 && <Button variant="outline" onClick={showPriorities} className="h-auto min-h-11 w-full justify-start whitespace-normal"><Bell className="size-4 shrink-0"/>{priorities.length}{attention.data?.limited ? "+" : ""} unresolved · {tier === "critical" ? "Customer needs a person" : tier === "overdue" ? "Overdue work" : "Upcoming work"}</Button>}
      {attention.isError && <p role="alert" className="text-xs text-destructive">Priority updates unavailable. <Button variant="ghost" size="sm" onClick={() => void attention.refetch()}>Retry</Button></p>}
      <div className="flex flex-wrap gap-2">{(manager ? ["team", "academy", "inventory", "activity"] as const : ["academy", "inventory", "activity"] as const).map(tool => <Button key={tool} variant="outline" size="sm" disabled={busy || active} onClick={() => void send(EXECUTIVE_TOOLS[tool].label)}>{EXECUTIVE_TOOLS[tool].label}</Button>)}</div>
      {showAttention && <AttentionList items={priorities} dealershipId={dealershipId} manager={attention.data?.manager ?? false} limited={attention.data?.limited ?? false} failed={attention.isError} refresh={() => void attention.refetch()} close={() => setExpanded(false)}/>}
      <div aria-live="polite" className="space-y-3">
        {turns.length > 0 && <ol aria-label={`Conversation with ${name}`} className="space-y-2">{turns.map((t, i) => <li key={i} className={t.role === "you" ? "ml-8 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground" : "mr-8 whitespace-pre-wrap rounded-lg border bg-muted px-3 py-2 text-sm"}><span className="sr-only">{t.role === "you" ? "You" : name}: </span>{t.text.replace(/\*\*(.+?)\*\*/g, "$1")}</li>)}</ol>}
        {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><RefreshCw className="size-4 motion-safe:animate-spin"/>Checking your authorized workspace…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}<Button variant="ghost" size="sm" onClick={() => void send(request)}>Retry</Button></p>}
        {reply && <><Button variant="outline" onClick={() => { setExpanded(false); open?.(); }}>Open full chat &amp; review suggestions<ArrowUpRight className="size-4"/></Button></>}
        {result?.academy && <div className="space-y-2"><Button asChild><a href={ACADEMY_LAUNCH_URL} target="_blank" rel="noopener noreferrer" onClick={call.stop}><GraduationCap className="size-4"/>Open DealerIQ Academy<ArrowUpRight className="size-4"/></a></Button><p role="status" className="text-sm">{result.academy.message}</p></div>}
        {result?.tool === 'gameplan' && <div className="space-y-2"><h3 className="font-semibold">Game Plan of the Day</h3>{result.daily_game_plan.available && 'plan' in result.daily_game_plan && result.daily_game_plan.plan ? <><p className="whitespace-pre-wrap text-sm">{result.daily_game_plan.plan.priorities}</p>{result.daily_game_plan.plan.targets.map(t=><p key={t.id} className="text-sm">{t.quantity} {t.label} · self-reported {t.reported} · checklist {t.task_status==='done'?'done':'open'}</p>)}<p className="text-xs text-muted-foreground">Calls and posts are not independently verified. Social posts need review and manual publishing in Marketing Studio.</p></>:<p className="text-sm">No published daily plan is available. No targets inferred.</p>}<Button asChild variant="outline"><Link to="/c/$dealershipId/marketing" params={{dealershipId}}>Open marketing drafts</Link></Button></div>}
        {result && ["inventory", "marketing", "qr"].includes(result.tool) && <>
          {result.tool === "qr" && <p className="text-sm">Select an exact vehicle, then review its existing print tools. No print job has been created.</p>}
          {!vehicle && <><p className="text-sm">{result.vehicles.length ? "Choose the exact vehicle; I won't guess a model or photo." : "No authorized inventory is available. No vehicle facts or images have been invented."}</p><div className="flex max-h-48 flex-col gap-1 overflow-y-auto">{(matches.length ? matches : result.vehicles).map(v => <Button key={v.id} variant="ghost" className="h-auto min-h-11 justify-start whitespace-normal text-left" onClick={() => setPicked(v.id)}>{[v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ")} · {v.stock_number ?? "No stock"}</Button>)}</div>{result.vehicles.length === 500 && <p className="text-xs text-muted-foreground">Showing the latest 500 vehicles; use Inventory for a full search.</p>}</>}
          {vehicle && vehiclePreview(vehicle)}
        </>}
        {result?.tool === "activity" && <><p className="text-xs text-muted-foreground">Live authorized open conversations; only D.A.I.V.E.-sourced customers are labeled D.A.I.V.E.</p>{result.conversations.map(c => <Button key={c.id} asChild variant="ghost" className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"><Link to="/d/$dealershipId/conversations" params={{ dealershipId }} search={{ conversation: c.id }}>{c.customer?.first_name ?? "Customer"} {c.customer?.last_name} · {c.customer?.source === "dave" ? "D.A.I.V.E. customer" : c.channel} · {c.handoff_status === "requested" ? "Waiting for a person" : c.status}<ArrowUpRight className="size-4 shrink-0"/></Link></Button>)}{!result.conversations.length && <p className="text-sm">No open conversations are visible to your account.</p>}</>}
        {result?.tool === "appointments" && <>{result.appointments.map(a => <p key={a.id} className="text-sm">{a.customer?.first_name ?? "Customer"} {a.customer?.last_name} · {a.kind.replace(/_/g, " ")} · {new Date(a.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {a.status}</p>)}{!result.appointments.length && <p className="text-sm">No appointments today in your current device timezone.</p>}</>}
        {result?.tool === "pipeline" && <><p className="text-sm">Visible customer pipeline ({result.customers.length}{result.customers.length === 500 ? " most recent" : ""} leads)</p><div className="flex flex-wrap gap-4 text-sm">{[...new Set(result.customers.map(c => c.status))].map(status => <p key={status}>{status}: <strong>{result.customers.filter(c => c.status === status).length}</strong></p>)}</div></>}
        {result?.tool === "lead" && <><form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); setReviewLead(true); }}>
          {(["first", "last", "email", "phone"] as const).map(field => <label key={field} className="space-y-1 text-xs font-medium">{field === "first" ? "First name" : field === "last" ? "Last name" : field === "email" ? "Email" : "Phone"}<Input type={field === "email" ? "email" : "text"} required={field === "first"} value={lead[field]} maxLength={field === "email" ? 200 : 80} onChange={e => { setLead({ ...lead, [field]: e.target.value }); setReviewLead(false); }}/></label>)}
          <Button type="submit" variant="outline" className="sm:col-span-2">Preview lead</Button></form>
          {reviewLead && <div className="border-s-2 border-primary pl-3"><p className="text-sm font-semibold">{lead.first} {lead.last}</p><p className="break-words text-sm">{lead.email} {lead.phone}</p><p className="mt-2 text-xs text-muted-foreground">Not saved · No contact consent recorded. Confirmation and atomic duplicate-safe creation are blocked until an isolated staging database is approved; this shared workspace will not receive assistant-created customers.</p><Button disabled size="sm" className="mt-2">Confirm creation · Blocked</Button></div>}</>}
        {result?.tool === "team" && <TeamOnboardingPanel dealershipId={dealershipId} roles={roles}/>}
        {result && result.tool === "schedule" && <><p className="text-sm">Pick the customer and time. I'll book it only after you confirm.</p><BookAppointmentForm key={request} dealershipId={dealershipId} manager={manager} source="assistant" defaultCustomerId={result.customers.find(c => request.toLowerCase().includes(c.first_name.toLowerCase()))?.id} /></>}
        {result && result.tool === "followup" && <><p className="text-sm">Choose the exact customer to review follow-up; nothing has been sent.</p>{result.customers.filter(c => request.toLowerCase().includes(c.first_name.toLowerCase())).map(c => <Button asChild key={c.id} variant="outline" size="sm"><Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: c.id }}>{c.first_name} {c.last_name}<ArrowUpRight className="size-4"/></Link></Button>)}<Button asChild variant="outline" size="sm"><Link to="/d/$dealershipId/leads" params={{ dealershipId }}>Review customer list<ArrowUpRight className="size-4"/></Link></Button></>}
        {result?.tool === "unavailable" && <p className="text-sm">That action isn't enabled here. I can look up inventory, review customer activity, show appointments, summarize your pipeline or prepare an ad draft. Publishing, outbound contact, payments, deletes and credit decisions are unavailable.</p>}
      </div>
      {composer}
      <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Availability & limits</summary><div className="mt-2 space-y-2"><p>Priorities reflect unresolved saved records, refreshed every five seconds while visible. The count is unresolved work, not unread messages. Scheduled appointments have no separate confirmation state. Voice uses live audio; customer actions remain review-only. Per-task snooze is unavailable. Read-only lookups do not call a model; general chat uses existing AI access and limits. Lead writes remain blocked pending isolated staging.</p><p>Illustrated identity, not real staff. No customer contact or publication occurs here.</p><Button variant="ghost" size="sm" disabled={!open} onClick={() => open?.()}><Sparkles className="size-4"/>Ask {name}</Button></div></details>
    </div></div>
  </section>;
}