import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { CalendarDays, History, MessagesSquare, StickyNote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, label } from "@/lib/crm/queries";
import { stripSelectionTag } from "@/lib/crm/handoff-presence";
import { leadRecordQuery } from "@/lib/crm/lead-progression";
import { cn } from "@/lib/utils";

const when = (at: string) => new Date(at).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
type Props = { dealershipId: string; customerId: string; nameOf: (id: string | null) => string };

/** Internal notes use the existing conversation note entry, so the same access rules and Conversations view apply. */
export function LeadNotes({ dealershipId, customerId, nameOf, userId, assignee }: Props & { userId: string; assignee: string | null }) {
  const qc = useQueryClient();
  const q = useQuery(leadRecordQuery(dealershipId, customerId));
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const notes = (q.data?.messages ?? []).filter((m) => m.kind === "note").reverse();

  async function add() {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      let conversationId = q.data?.conversations[0]?.id ?? null;
      if (!conversationId) {
        // A lead always gets its conversation when it is added; this only covers a lead that somehow has none.
        const made = await supabase.from("conversations").insert({ dealership_id: dealershipId, customer_id: customerId, created_by: userId, assigned_to: assignee ?? userId }).select("id").single();
        if (made.error) throw new Error(made.error.message);
        conversationId = made.data.id;
      }
      const saved = await supabase.from("conversation_messages").insert({ dealership_id: dealershipId, conversation_id: conversationId, kind: "note", body: text, author_id: userId }).select("id").single();
      if (saved.error) throw new Error(saved.error.message);
      setBody("");
      toast.success("Note saved.");
      await qc.invalidateQueries({ queryKey: ["lead-detail", customerId] });
      qc.invalidateQueries({ queryKey: ["messages", conversationId] });
      qc.invalidateQueries({ queryKey: ["conversations", dealershipId] });
    } catch (e) {
      toast.error(e instanceof Error ? `Note not saved: ${e.message}` : "Note not saved.");
    } finally { setBusy(false); }
  }

  return (
    <CollapsiblePanel id="lead-notes" title="Notes" icon={<StickyNote className="size-4" />} tone="amber" summary={q.isLoading ? "Loading…" : notes.length ? `${notes.length} internal note${notes.length === 1 ? "" : "s"} · latest ${when(notes[0]!.created_at)}` : "No notes yet"}>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Textarea aria-label="New note" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={3} placeholder="Only your team sees internal notes. Nothing is sent to the customer." />
        <div className="flex justify-end"><Button type="submit" disabled={busy || !body.trim() || q.isLoading} className="min-h-11">{busy ? "Saving…" : "Add note"}</Button></div>
      </form>
      {q.isError && <p role="alert" className="mt-2 text-sm text-destructive">Notes could not be loaded. Refresh to try again.</p>}
      <ul aria-label="Saved notes" className="mt-3 space-y-2">
        {notes.map((n) => <li key={n.id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{n.author_id ? nameOf(n.author_id) : "System summary"} · {when(n.created_at)}</p><p className="whitespace-pre-wrap">{n.body}</p></li>)}
      </ul>
    </CollapsiblePanel>
  );
}

/** Complete transcripts, limited to conversations and assistant sessions whose stored customer id is this lead. */
export function LeadTranscripts({ dealershipId, customerId, nameOf }: Props) {
  const q = useQuery(leadRecordQuery(dealershipId, customerId));
  const d = q.data;
  const total = (d?.conversations.length ?? 0) + (d?.sessions.length ?? 0);
  const who = (kind: string, author: string | null) => kind === "customer" ? "Customer" : kind === "note" ? `Internal note · ${author ? nameOf(author) : "System summary"}` : kind === "dave" ? label("dave") : kind === "system" ? "System" : author ? nameOf(author) : "Staff";
  return (
    <CollapsiblePanel id="lead-transcripts" title="Conversations & transcripts" icon={<MessagesSquare className="size-4" />} tone="teal" summary={q.isLoading ? "Loading…" : total ? `${total} linked conversation${total === 1 ? "" : "s"}` : "No linked conversations"}>
      {q.isError && <p role="alert" className="text-sm text-destructive">Transcripts could not be loaded. Refresh to try again.</p>}
      {d && !total && <p className="text-sm text-muted-foreground">No conversation is linked to this lead yet. Chats that were never linked to a customer record are not shown here.</p>}
      <div className="space-y-2">
        {d?.conversations.map((c, i) => {
          const msgs = d.messages.filter((m) => m.conversation_id === c.id);
          return (
            <details key={c.id} open={i === 0} className="rounded-lg border">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 px-3 py-2 text-sm font-semibold">{CHANNELS[c.channel] ?? label(c.channel)}<span className="font-normal text-muted-foreground">· started {when(c.created_at)} · {msgs.length} message{msgs.length === 1 ? "" : "s"} · {c.handler === "dave" ? `${label("dave")} handling` : "staff handling"}</span></summary>
              <ol className="max-h-[28rem] space-y-2 overflow-y-auto border-t p-3">
                {msgs.map((m) => <li key={m.id} className={cn("rounded-lg px-3 py-2 text-sm", m.kind === "customer" ? "bg-muted/50" : m.kind === "note" ? "bg-kpi-amber/10" : "bg-primary/5")}><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{who(m.kind, m.author_id)} · {when(m.created_at)}</p><p className="whitespace-pre-wrap">{stripSelectionTag(m.body)}</p></li>)}
                {!msgs.length && <li className="text-sm text-muted-foreground">No messages in this conversation yet.</li>}
              </ol>
            </details>
          );
        })}
        {d?.sessions.map((s) => {
          const msgs = d.sessionMessages.filter((m) => m.session_id === s.id && (m.role === "customer" || m.role === "dave"));
          return (
            <details key={s.id} className="rounded-lg border">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 px-3 py-2 text-sm font-semibold">{label("dave")} session<span className="font-normal text-muted-foreground">· started {when(s.created_at)} · {msgs.length} message{msgs.length === 1 ? "" : "s"}{s.mode === "sandbox" ? " · TEST" : ""}</span></summary>
              <ol className="max-h-[28rem] space-y-2 overflow-y-auto border-t p-3">
                {msgs.map((m) => <li key={m.id} className={cn("rounded-lg px-3 py-2 text-sm", m.role === "customer" ? "bg-muted/50" : "bg-primary/5")}><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{m.role === "customer" ? "Customer" : label("dave")} · {when(m.created_at)}</p><p className="whitespace-pre-wrap">{stripSelectionTag(m.body)}</p></li>)}
                {!msgs.length && <li className="text-sm text-muted-foreground">No messages saved for this session.</li>}
              </ol>
            </details>
          );
        })}
      </div>
    </CollapsiblePanel>
  );
}

export function LeadSchedule({ dealershipId, customerId, nameOf }: Props) {
  const q = useQuery(leadRecordQuery(dealershipId, customerId));
  const appts = q.data?.appointments ?? [], tasks = q.data?.tasks ?? [];
  const now = Date.now();
  const openTasks = tasks.filter((t) => t.status === "open");
  return (
    <CollapsiblePanel id="lead-schedule" title="Appointments & follow-up" icon={<CalendarDays className="size-4" />} tone="violet" defaultOpen={false}
      summary={q.isLoading ? "Loading…" : `${appts.length} appointment${appts.length === 1 ? "" : "s"} · ${openTasks.length} open follow-up${openTasks.length === 1 ? "" : "s"}`}>
      {q.isError && <p role="alert" className="text-sm text-destructive">Could not be loaded. Refresh to try again.</p>}
      <h3 className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Follow-up</h3>
      <ul className="mt-1 space-y-2 text-sm">
        {tasks.map((t) => { const late = t.status === "open" && new Date(t.due_at).getTime() < now; return <li key={t.id} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><p className={cn("font-semibold", late && "text-destructive")}>{t.title}</p><p className="text-xs text-muted-foreground">{t.completed_at ? `Completed ${when(t.completed_at)}` : `${late ? "Overdue · due" : "Due"} ${when(t.due_at)}`} · {nameOf(t.assigned_to)}</p></li>; })}
        {!tasks.length && <li className="text-muted-foreground">No follow-up scheduled.</li>}
      </ul>
      <h3 className="mt-4 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Appointments</h3>
      <ul className="mt-1 space-y-2 text-sm">
        {appts.map((a) => <li key={a.id} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><p className="font-semibold">{label(a.kind)} · {when(a.starts_at)}</p><p className="text-xs text-muted-foreground">{label(a.status)} · {nameOf(a.assigned_to)}</p>{a.notes && <p className="mt-1 whitespace-pre-wrap text-xs">{a.notes}</p>}</li>)}
        {!appts.length && <li className="text-muted-foreground">No appointments booked.</li>}
      </ul>
    </CollapsiblePanel>
  );
}

export function LeadHistory({ dealershipId, customerId, nameOf, createdAt, source }: Props & { createdAt: string; source: string }) {
  const q = useQuery(leadRecordQuery(dealershipId, customerId));
  const pair = (v: unknown): [unknown, unknown] | null => (Array.isArray(v) && v[0] !== v[1] ? [v[0], v[1]] : null);
  const events = (q.data?.audits ?? []).flatMap((e) => {
    const d = (e.details ?? {}) as Record<string, unknown>;
    const stage = pair(d["status"]), rep = pair(d["assigned_to"]);
    return [
      ...(stage ? [{ id: `${e.id}-s`, at: e.created_at, text: `Stage changed: ${label(String(stage[0]))} → ${label(String(stage[1]))}`, by: e.actor_id }] : []),
      ...(rep ? [{ id: `${e.id}-a`, at: e.created_at, text: `Reassigned: ${nameOf(typeof rep[0] === "string" ? rep[0] : null)} → ${nameOf(typeof rep[1] === "string" ? rep[1] : null)}`, by: e.actor_id }] : []),
    ];
  });
  return (
    <CollapsiblePanel id="lead-history" title="History" icon={<History className="size-4" />} tone="blue" defaultOpen={false} summary={q.isLoading ? "Loading…" : events.length ? `${events.length} recorded change${events.length === 1 ? "" : "s"}` : "No stage or assignment changes recorded"}>
      {q.isError && <p role="alert" className="text-sm text-destructive">History could not be loaded. Refresh to try again.</p>}
      <ol className="space-y-3 border-s ps-4 text-sm">
        {events.map((e) => <li key={e.id}><p className="font-semibold">{e.text}</p><p className="text-xs text-muted-foreground">{when(e.at)}{e.by ? ` · ${nameOf(e.by)}` : ""}</p></li>)}
        <li><p className="font-semibold">Lead added</p><p className="text-xs text-muted-foreground">{when(createdAt)} · {label(source)}</p></li>
      </ol>
      <p className="mt-3 text-[11px] text-muted-foreground">Shows the recorded changes your role is permitted to see.</p>
    </CollapsiblePanel>
  );
}
