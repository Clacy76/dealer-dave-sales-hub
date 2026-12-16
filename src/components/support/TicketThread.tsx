import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CATEGORIES, PRIORITIES, STATUSES, isUrgentActive, label, replyInput, statusActions, supportError, threadQuery, ticketLabel, when, type Status } from "@/lib/support/support";

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", status === "resolved" ? "border-border text-muted-foreground" : status === "in_progress" ? "border-primary/50 bg-primary/10 text-primary" : "border-warning/60 bg-warning/15 text-foreground")}>{label(STATUSES, status)}</span>;
}
export function PriorityBadge({ priority, status }: { priority: string; status: string }) {
  const urgent = isUrgentActive({ priority, status });
  return <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", urgent ? "border-destructive bg-destructive text-destructive-foreground" : priority === "urgent" || priority === "high" ? "border-destructive/50 text-destructive" : "border-border text-muted-foreground")}>{label(PRIORITIES, priority)}</span>;
}

/** One ticket with its replies. The database decides who may open, reply and change status; this only renders the result. */
export function TicketThread({ userId, ticketId, onBack }: { userId: string; ticketId: string; onBack?: () => void }) {
  const qc = useQueryClient();
  const q = useQuery(threadQuery(userId, ticketId));
  const [body, setBody] = useState("");
  const requestId = useRef(crypto.randomUUID());
  const refresh = () => qc.invalidateQueries({ queryKey: ["support", userId] });
  const updatedAt = q.dataUpdatedAt;
  useEffect(() => {
    if (!updatedAt) return;
    // Opening the thread marks only this person's alerts for this ticket as read.
    void supabase.rpc("support_alerts_mark_read", { _ticket_id: ticketId }).then(({ data }) => { if (data) void qc.invalidateQueries({ queryKey: ["support", userId] }); });
  }, [updatedAt, ticketId, userId, qc]);

  const reply = useMutation({
    mutationFn: async () => {
      const text = replyInput.safeParse(body);
      if (!text.success) throw new Error(text.error.issues[0]?.message ?? "Write a reply first.");
      const { error } = await supabase.rpc("support_ticket_reply", { _ticket_id: ticketId, _body: text.data, _request_id: requestId.current });
      if (error) throw new Error(supportError(error.message));
    },
    onSuccess: () => { setBody(""); requestId.current = crypto.randomUUID(); toast.success("Reply sent"); void refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const setStatus = useMutation({
    mutationFn: async (to: Status) => { const { error } = await supabase.rpc("support_ticket_set_status", { _ticket_id: ticketId, _status: to }); if (error) throw new Error(supportError(error.message)); return to; },
    onSuccess: (to) => { toast.success(`Ticket is now ${label(STATUSES, to)}`); void refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isPending) return <p role="status" className="p-4 text-sm text-muted-foreground">Loading ticket…</p>;
  if (q.isError) return <div className="p-4 text-sm"><p role="alert">{supportError(q.error.message)}</p>{onBack && <Button variant="outline" className="mt-3" onClick={onBack}><ArrowLeft />Back</Button>}</div>;
  const { ticket: t, messages, viewer } = q.data;
  return (
    <article aria-label={`Ticket ${ticketLabel(t.ticket_number)}`} className="space-y-4">
      {onBack && <Button variant="ghost" size="sm" className="-ms-2 min-h-11" onClick={onBack}><ArrowLeft />All tickets</Button>}
      <header className={cn("rounded-xl border p-4", isUrgentActive(t) && "border-destructive/60 bg-destructive/5")}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold">{ticketLabel(t.ticket_number)}</span>
          <StatusBadge status={t.status} /><PriorityBadge priority={t.priority} status={t.status} />
          <span className="text-xs text-muted-foreground">{label(CATEGORIES, t.category)}</span>
        </div>
        <h2 className="mt-2 text-lg font-semibold [overflow-wrap:anywhere]">{t.subject}</h2>
        <p className="text-xs text-muted-foreground">{viewer === "staff" ? <>{t.dealership_name ?? "Dealership"} · {t.reporter_name ?? "Reporter"}{t.reporter_email ? ` · ${t.reporter_email}` : ""} · </> : null}Opened <time dateTime={t.created_at}>{when(t.created_at)}</time></p>
        <p className="mt-3 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{t.description}</p>
        {viewer === "staff" && <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="text-xs font-semibold text-muted-foreground">Set status</span>
          {statusActions(t.status).map((a) => <Button key={a.to} size="sm" variant={a.to === "resolved" ? "default" : "outline"} className="min-h-10" disabled={setStatus.isPending} onClick={() => setStatus.mutate(a.to)}>{a.label}</Button>)}
        </div>}
      </header>
      <ol aria-label="Replies" className="space-y-2">
        {messages.length === 0 && <li className="text-sm text-muted-foreground">No replies yet.{viewer === "reporter" ? " DealerIQ Support has been alerted." : ""}</li>}
        {messages.map((m) => m.kind === "status"
          ? <li key={m.id} className="text-center text-xs text-muted-foreground">{m.body} · {m.author} · <time dateTime={m.created_at}>{when(m.created_at)}</time></li>
          : <li key={m.id} className={cn("rounded-xl border p-3", m.from_staff ? "border-primary/30 bg-primary/5" : "bg-card", m.mine && "ms-6")}>
              <p className="text-xs font-semibold">{m.mine ? "You" : m.author}{m.from_staff && !m.mine && m.author !== "DealerIQ Support" ? " · DealerIQ Support" : ""} <time className="font-normal text-muted-foreground" dateTime={m.created_at}>· {when(m.created_at)}</time></p>
              <p className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{m.body}</p>
            </li>)}
      </ol>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); reply.mutate(); }}>
        <Label htmlFor={`reply-${ticketId}`}>{viewer === "staff" ? "Reply to the dealership" : "Reply to DealerIQ Support"}</Label>
        <Textarea id={`reply-${ticketId}`} value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={4000} placeholder="Write your reply…" />
        {viewer === "reporter" && t.status === "resolved" && <p className="text-xs text-muted-foreground">Replying will reopen this ticket.</p>}
        <Button type="submit" className="min-h-11" disabled={reply.isPending || !body.trim()}><Send />{reply.isPending ? "Sending…" : "Send reply"}</Button>
      </form>
    </article>
  );
}
