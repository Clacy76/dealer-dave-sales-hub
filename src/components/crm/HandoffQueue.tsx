import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { label } from "@/lib/crm/queries";

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const fmt = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export type QueueRow = Database["public"]["Functions"]["handoff_queue"]["Returns"][number];

export function HandoffQueue({ dealershipId, queue, now, me, manager, people, nameOf, onChange, toAck }: {
  dealershipId: string; queue: QueueRow[]; now: number; me: string; manager: boolean;
  people: { id: string; user_id: string }[]; nameOf: (id: string | null) => string; onChange: () => void; toAck: QueueRow[];
}) {
  async function claim(id: string) {
    const { error } = await supabase.rpc("claim_handoff", { _conversation_id: id });
    if (error) toast.error(error.message); else { toast.success("Claimed. It's yours now; read the history and acknowledge."); onChange(); }
  }
  async function reassign(convId: string, userId: string) {
    const { data: conv } = await supabase.from("conversations").select("customer_id").eq("id", convId).single();
    const a = await supabase.from("conversations").update({ assigned_to: userId }).eq("id", convId);
    const b = conv ? await supabase.from("customers").update({ assigned_to: userId }).eq("id", conv.customer_id) : { error: null };
    if (a.error || b.error) toast.error((a.error ?? b.error)!.message); else { toast.success("Reassigned. Logged in activity."); onChange(); }
  }
  return (
    <CollapsiblePanel id="handoffs" title="D.A.I.V.E. → salesperson handoffs" icon={<Bell className="size-4" />} tone="amber"
      urgent={queue.some((h) => h.status === "requested") || toAck.length > 0}
      summary={queue.some((h) => h.status === "requested") ? `${queue.filter((h) => h.status === "requested").length} waiting for a salesperson — claim now` : toAck.length ? `${toAck.length} claimed by you, needs acknowledgement` : "No handoffs waiting"}>
      {toAck.map((h) => <AckCard key={h.conversation_id} dealershipId={dealershipId} h={h} me={me} onChange={onChange} />)}
      <ul className="divide-y text-sm">
        {queue.filter((h) => !(h.status === "claimed" && h.claimed_by === me)).map((h) => {
          const due = h.sla_due_at ? new Date(h.sla_due_at).getTime() : null;
          const mins = due ? Math.round((due - now) / 60000) : null;
          return (
            <li key={h.conversation_id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="mr-auto">
                <div className="font-medium">{h.customer_first_name} <span className="text-xs text-muted-foreground">via {label(h.channel)}</span></div>
                <div className="text-xs text-muted-foreground">{h.reason || "No reason given"} · requested {h.requested_at ? fmt(h.requested_at) : "—"}</div>
              </div>
              {h.status === "requested" ? (
                <>
                  <Badge variant={mins != null && mins < 0 ? "destructive" : "secondary"}>{mins == null ? "No target" : mins < 0 ? `${-mins} min overdue` : `${mins} min left`}</Badge>
                  <Button size="sm" onClick={() => claim(h.conversation_id)}>Claim</Button>
                </>
              ) : <Badge variant="outline">Claimed by {nameOf(h.claimed_by)}{h.ack_at ? " · acknowledged" : ""}</Badge>}
              {manager && (
                <select aria-label="Reassign handoff" className={sel} defaultValue="" onChange={(e) => e.target.value && reassign(h.conversation_id, e.target.value)}>
                  <option value="">Reassign…</option>{people.map((p) => <option key={p.id} value={p.user_id}>{nameOf(p.user_id)}</option>)}
                </select>
              )}
            </li>
          );
        })}
        {!queue.length && <li className="py-3 text-muted-foreground">No handoffs waiting.</li>}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">D.A.I.V.E.'s automatic customer chat isn't switched on yet, so handoffs come from staff using "Request salesperson" in Conversations.</p>
    </CollapsiblePanel>
  );
}

function AckCard({ dealershipId, h, me, onChange }: { dealershipId: string; h: QueueRow; me: string; onChange: () => void }) {
  const msgs = useQuery({ queryKey: ["messages", h.conversation_id], queryFn: async () => {
    const { data, error } = await supabase.from("conversation_messages").select("*").eq("conversation_id", h.conversation_id).order("created_at"); if (error) throw error; return data; } });
  async function ack() {
    const { error } = await supabase.from("conversations").update({ handoff_status: "acknowledged" }).eq("id", h.conversation_id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("conversation_reads").upsert({ user_id: me, conversation_id: h.conversation_id, last_read_at: new Date().toISOString() });
    toast.success("Acknowledged."); onChange();
  }
  return (
    <div className="mb-3 rounded-md border-2 border-primary p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div><b>{h.customer_first_name}</b> · claimed {h.claimed_at ? fmt(h.claimed_at) : ""} · {h.reason || "no reason"}</div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" asChild><Link to="/d/$dealershipId/conversations" params={{ dealershipId }}>Open inbox</Link></Button>
          <Button size="sm" onClick={ack}>I've read it: acknowledge</Button>
        </div>
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded bg-muted/40 p-2 text-sm">
        {(msgs.data ?? []).map((m) => (
          <div key={m.id} className={m.kind === "system" ? "text-center text-xs text-muted-foreground" : ""}>
            {m.kind !== "system" && <span className="text-xs font-medium text-muted-foreground">{m.kind === "note" ? "Note" : label(m.kind)} · {fmt(m.created_at)}: </span>}{m.body}
          </div>
        ))}
      </div>
    </div>
  );
}

