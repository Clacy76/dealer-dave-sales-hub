import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Check, X, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { agentsForRoles, type AgentId, type FocusType, type Proposal } from "@/lib/agents/catalog";
import { assistantChat, assistantAct } from "@/lib/agents/assistant.functions";
import { assistantDisplayName } from "@/lib/agents/identity";
import { assistantLeadContext } from "@/lib/agents/lead-context.functions";
import { academyLaunch } from "@/lib/academy/launch";
import { useLocation } from "@tanstack/react-router";

type Focus = { type: FocusType; id?: string; label?: string };
const FocusCtx = createContext<{ focus: Focus; setFocus: (f: Focus) => void; open: (f?: Focus) => void } | null>(null);

const AgentOpenCtx = createContext<((agent: AgentId) => void) | null>(null);
export const useOpenTeamAgent = () => useContext(AgentOpenCtx);
const ExecutiveOpenCtx = createContext<(() => void) | null>(null);
export const useOpenExecutiveAssistant = () => useContext(ExecutiveOpenCtx);
const IdentityCtx = createContext(assistantDisplayName(undefined));
export const useAssistantName = () => useContext(IdentityCtx);
export const useOpenAssistant = () => useContext(FocusCtx)?.open ?? null;

/** Pages call this to tell the assistant what the user is looking at. Only ids are passed; the server re-reads under RLS. */
export function useAssistantFocus(f: Focus | null) {
  const c = useContext(FocusCtx);
  const key = f ? `${f.type}:${f.id}:${f.label}` : "";
  useEffect(() => {
    if (!c || !f) return;
    c.setFocus(f);
    return () => c.setFocus({ type: "general" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
export function AskAssistantButton({ focus, label }: { focus: Focus; label?: string }) {
  const c = useContext(FocusCtx);
  const name = useAssistantName();
  if (!c) return null;
  return <Button size="sm" variant="outline" onClick={() => c.open(focus)}><Bot className="mr-1 h-4 w-4" />{label ?? `Ask ${name}`}</Button>;
}

const LABEL: Record<FocusType, string> = { general: "General", lead: "Lead", conversation: "Conversation", vehicle: "Vehicle", appointment: "Appointment", deal: "Deal" };

export function AssistantDock({ dealershipId, roles, children }: { dealershipId: string; roles: string[]; children: ReactNode }) {
  const { pathname } = useLocation();
  const dashboard = /^\/[dc]\/[0-9a-f-]{36}\/?$/.test(pathname);
  const [focus, setFocus] = useState<Focus>({ type: "general" });
  const [isOpen, setOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentId>("sales");
  const saved = useQuery({ queryKey: ["assistant-name", dealershipId], queryFn: async () => (await supabase.from("dealerships").select("assistant_name").eq("id", dealershipId).maybeSingle()).data?.assistant_name ?? null });
  const name = assistantDisplayName(saved.data);
  const openAgent = (agent: AgentId) => {
    if (!agentsForRoles(roles).some(a => a.id === agent)) return;
    setSelectedAgent(agent); setFocus({ type: "general" }); setOpen(true);
  };
  const ctx = useMemo(() => ({ focus, setFocus, open: (f?: Focus) => { setSelectedAgent("sales"); if (f) setFocus(f); setOpen(true); } }), [focus]);
  return (
    <IdentityCtx.Provider value={name}><FocusCtx.Provider value={ctx}>
      <AgentOpenCtx.Provider value={openAgent}>
      <ExecutiveOpenCtx.Provider value={() => openAgent("sales")}>
      {children}
      {!dashboard && <Button onClick={() => ctx.open()} className="fixed bottom-4 right-4 z-40 size-12 rounded-full p-0 shadow-lg md:bottom-5 md:right-5 md:h-10 md:w-auto md:rounded-md md:px-4" aria-label={`Ask ${name}`}><Bot className="h-5 w-5 md:mr-2 md:h-4 md:w-4" /><span className="hidden md:inline">Ask {name}</span></Button>}
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent className="crm-assistant-sheet flex w-full flex-col gap-3 sm:max-w-lg">
          <AssistantPanel key={`${selectedAgent}/${focus.type}/${focus.id ?? "general"}`} initialAgent={selectedAgent} dealershipId={dealershipId} roles={roles} focus={focus} />
        </SheetContent>
      </Sheet>
      </ExecutiveOpenCtx.Provider>
      </AgentOpenCtx.Provider>
    </FocusCtx.Provider></IdentityCtx.Provider>
  );
}

type Msg = { id: string; role: string; body: string; proposals: (Proposal & { status?: string; result?: string })[] };

function AssistantPanel({ dealershipId, roles, focus, initialAgent }: { dealershipId: string; roles: string[]; focus: Focus; initialAgent: AgentId }) {
  const agents = agentsForRoles(roles);
  const agent: AgentId = agents.some(a => a.id === initialAgent) ? initialAgent : agents[0]?.id ?? "sales";
  const name = useAssistantName();
  const readLead = useServerFn(assistantLeadContext);
  const lead = useQuery({ queryKey: ["assistant-lead-context", dealershipId, focus.id], enabled: focus.type === "lead" && !!focus.id, queryFn: () => { if (!focus.id) throw new Error("Lead required"); return readLead({ data: { dealershipId, customerId: focus.id } }); } });
  const [threadId, setThreadId] = useState<string | undefined>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [academy, setAcademy] = useState<ReturnType<typeof academyLaunch> | null>(null);
  const chat = useServerFn(assistantChat); const act = useServerFn(assistantAct);
  const qc = useQueryClient();

  // Continuity: resume the latest chat for this agent + screen.
  const threads = useQuery({
    queryKey: ["assistant-threads", dealershipId, agent, focus.type, focus.id ?? null],
    queryFn: async () => {
      let q = supabase.from("assistant_threads").select("id, title, updated_at").eq("dealership_id", dealershipId).eq("agent", agent).eq("context_type", focus.type).order("updated_at", { ascending: false }).limit(5);
      q = focus.id ? q.eq("context_id", focus.id) : q.is("context_id", null);
      return (await q).data ?? [];
    },
  });
  useEffect(() => { setThreadId(threads.data?.[0]?.id); }, [threads.data]);
  const msgs = useQuery({
    queryKey: ["assistant-msgs", threadId], enabled: !!threadId,
    queryFn: async () => {
      if (!threadId) return [];
      return ((await supabase.from("assistant_messages").select("id, role, body, proposals").eq("thread_id", threadId).order("created_at")).data ?? []) as unknown as Msg[];
    },
  });

  async function send() {
    if (!text.trim()) return;
    setBusy(true); setErr(null);
    try {
      const r = await chat({ data: { dealershipId, agent, threadId, focus: { type: focus.type, ...(focus.id ? { id: focus.id } : {}) }, message: text.trim(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, now: new Date().toString() } });
      if ("error" in r && r.error) setErr(r.error);
      else if ("academy" in r && r.academy) { setAcademy(r.academy); setText(""); }
      else if ("threadId" in r) { setText(""); setThreadId(r.threadId); await qc.invalidateQueries({ queryKey: ["assistant-msgs", r.threadId] }); qc.invalidateQueries({ queryKey: ["assistant-threads"] }); }
    } catch { setErr("The assistant couldn't respond. Try again."); }
    setBusy(false);
  }
  async function decide(messageId: string, index: number, decision: "confirm" | "dismiss") {
    const r = await act({ data: { messageId, index, decision } });
    if ("error" in r && r.error) setErr(r.error);
    await qc.invalidateQueries({ queryKey: ["assistant-msgs", threadId] });
    qc.invalidateQueries();
  }
  const current = agents.find((a) => a.id === agent);
  if (!current) return null;
  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2"><Bot className="h-5 w-5" />{name}</SheetTitle>
        <SheetDescription>Suggestions only. Nothing is sent to customers; actions run only after you confirm, and every step is logged.</SheetDescription>
      </SheetHeader>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Internal Executive Assistant · Human-led decisions</span>
        <Button size="sm" variant="ghost" onClick={() => setThreadId(undefined)} aria-label="New chat"><Plus className="h-3 w-3" />New</Button>
      </div>
      <Badge variant="secondary" className="w-fit">Context: {LABEL[focus.type]}{focus.label ? ` · ${focus.label}` : ""}</Badge>
      {academy && <div className="space-y-2"><Button asChild><a href={academy.url} target="_blank" rel="noopener noreferrer">{academy.label}</a></Button><p role="status" className="text-xs text-muted-foreground">{academy.message}</p></div>}
      {focus.type === "lead" && <div className="space-y-2 border-s-2 border-primary pl-3 text-sm" aria-label="Authorized lead context">{lead.isPending ? <p role="status">Reading this lead…</p> : lead.error ? <p role="alert">Lead context unavailable; no customer facts assumed.</p> : lead.data && <><p className="font-semibold">{lead.data.lead.first_name} {lead.data.lead.last_name}</p><p className="text-xs text-muted-foreground">{lead.data.lead.status} · {lead.data.lead.source} · {lead.data.lead.contact_consent_at ? "Consent recorded; check channel opt-ins" : "No contact consent recorded"}</p>{lead.data.conversations.map(c => <p key={c.id} className="text-xs">{c.handler === "dave" ? "D.A.I.V.E." : "Staff"} · {c.status} · Handoff: {c.handoff_status ?? "none"}{c.handoff_reason ? ` · ${c.handoff_reason}` : ""}</p>)}{!lead.data.conversations.length && <p className="text-xs">No authorized conversations.</p>}<div className="flex flex-wrap gap-1">{["Summarize this lead", "Draft a follow-up for review", "Suggest the next action"].map(s => <Button key={s} variant="outline" size="sm" onClick={() => setText(s)}>{s}</Button>)}</div></>}</div>}
      <div className="flex-1 space-y-3 overflow-y-auto rounded-md border p-3" aria-live="polite">
        {!threadId && <p className="text-sm text-muted-foreground">Ask {name} about this {LABEL[focus.type].toLowerCase()}.</p>}
        {(threadId ? msgs.data ?? [] : []).map((m) => (
          <div key={m.id} className={m.role === "user" ? "ml-8 rounded-md bg-muted p-2 text-sm" : "mr-4 text-sm"}>
            <p className="whitespace-pre-wrap">{m.body}</p>
            {m.proposals?.map((p, i) => (
              <div key={i} className="mt-2 rounded-md border p-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Proposed {p.type}</p>
                <p className="text-sm">{p.type === "task" ? `${p.title} — due ${new Date(p.due_at).toLocaleString()}` : p.type === "appointment" ? `${p.kind.replace("_", " ")} ${new Date(p.starts_at).toLocaleString()} (${p.minutes} min) ${p.notes}` : `Internal note: ${p.body}`}</p>
                {p.status === "pending" ? (
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => decide(m.id, i, "confirm")}><Check className="mr-1 h-3 w-3" />Confirm</Button>
                    <Button size="sm" variant="outline" onClick={() => decide(m.id, i, "dismiss")}><X className="mr-1 h-3 w-3" />Dismiss</Button>
                  </div>
                ) : <Badge variant={p.status === "done" ? "default" : "secondary"} className="mt-2">{p.result ?? p.status}</Badge>}
              </div>
            ))}
          </div>
        ))}
        {busy && <p className="text-sm text-muted-foreground" role="status">{name} is thinking…</p>}
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="flex gap-2">
        <Textarea aria-label="Message the assistant" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder={`Message ${name}…`} />
        <Button onClick={send} disabled={busy || !text.trim()}>Send</Button>
      </div>
    </>
  );
}
