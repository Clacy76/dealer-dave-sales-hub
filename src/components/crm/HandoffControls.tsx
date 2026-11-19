import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Handshake, BellRing, CheckCircle2, MessageSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";

const STATUS: Record<string, string> = { none: "No handoff", requested: "Waiting for a salesperson", claimed: "Accepted", acknowledged: "Acknowledged" };

/** Dave-to-salesperson handoff for one customer. All checks happen in the database (RLS, claim_handoff, handoff_guard) and are audited there. */
export function HandoffControls({ dealershipId, customerId, label = "Handoff" }: { dealershipId: string; customerId: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Handshake className="mr-1 size-4" />{label}</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Handshake className="size-5 text-primary" />D.A.I.V.E. → salesperson handoff</DialogTitle>
          <DialogDescription>Request a human, accept it, and see what D.A.I.V.E. and the customer have said. Every step is logged.</DialogDescription>
        </DialogHeader>
        {open && <HandoffBody dealershipId={dealershipId} customerId={customerId} />}
      </DialogContent>
    </Dialog>
  );
}

export function HandoffBody({ dealershipId, customerId }: { dealershipId: string; customerId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const key = ["handoff", customerId];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data: conv } = await supabase.from("conversations").select("id, handler, handoff_status, handoff_reason, handoff_claimed_by, handoff_sla_due_at, assigned_to").eq("customer_id", customerId).order("last_message_at", { ascending: false }).limit(1).maybeSingle();
      const { data: msgs } = conv ? await supabase.from("conversation_messages").select("id, kind, body, created_at").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(8) : { data: [] };
      return { conv, msgs: (msgs ?? []).reverse() };
    },
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["my-day"] }); qc.invalidateQueries({ queryKey: ["conversations", dealershipId] }); qc.invalidateQueries({ queryKey: ["customers", dealershipId] }); };
  async function run(fn: () => Promise<{ error: { message: string } | null }>, ok: string) {
    setBusy(true); const { error } = await fn(); setBusy(false);
    if (error) toast.error(error.message); else { toast.success(ok); refresh(); }
  }
  async function request() {
    let id = q.data?.conv?.id;
    if (!id) {
      const { data, error } = await supabase.from("conversations").insert({ dealership_id: dealershipId, customer_id: customerId, created_by: user!.id, channel: "web_chat", handler: "dave" }).select("id").single();
      if (error || !data) { toast.error(error?.message ?? "Could not start a conversation"); return; }
      id = data.id;
    }
    await run(async () => await supabase.from("conversations").update({ handoff_status: "requested", handoff_reason: reason.trim().slice(0, 500) || null }).eq("id", id!), "Handoff requested. A 15-minute reply target started.");
  }
  async function accept() {
    const id = q.data!.conv!.id;
    setBusy(true);
    const c = await supabase.rpc("claim_handoff", { _conversation_id: id });
    if (c.error) { setBusy(false); toast.error(c.error.message); return; }
    const a = await supabase.from("conversations").update({ handoff_status: "acknowledged" }).eq("id", id);
    setBusy(false);
    if (a.error) toast.error(a.error.message); else { toast.success("Handoff accepted. The customer is now yours."); refresh(); }
  }
  if (q.isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  const conv = q.data?.conv;
  const st = conv?.handoff_status ?? "none";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={st === "requested" ? "destructive" : st === "none" ? "secondary" : "default"}>{STATUS[st]}</Badge>
        {conv && <Badge variant="outline">{conv.handler === "dave" ? "D.A.I.V.E. is handling" : "Staff is handling"}</Badge>}
        {st === "requested" && conv?.handoff_sla_due_at && <span className="text-xs text-muted-foreground">Reply by {new Date(conv.handoff_sla_due_at).toLocaleTimeString()}</span>}
      </div>
      {conv?.handoff_reason && <p className="text-sm"><b>Reason:</b> {conv.handoff_reason}</p>}
      <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border bg-muted/30 p-3" aria-label="Conversation context">
        <p className="flex items-center gap-1 text-xs font-semibold uppercase text-muted-foreground"><MessageSquare className="size-3" />Recent conversation</p>
        {(q.data?.msgs ?? []).map((m) => (
          <p key={m.id} className="text-sm"><span className="font-medium capitalize">{m.kind === "dave" ? "D.A.I.V.E." : m.kind}:</span> {m.body}</p>
        ))}
        {!q.data?.msgs.length && <p className="text-sm text-muted-foreground">No messages yet.</p>}
      </div>
      {(st === "none" || st === "acknowledged") && (
        <div className="flex gap-2">
          <Input aria-label="Handoff reason" placeholder="Reason (optional), e.g. ready for test drive" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          <Button disabled={busy} onClick={request}><BellRing className="mr-1 size-4" />Request handoff from D.A.I.V.E.</Button>
        </div>
      )}
      {st === "requested" && <Button disabled={busy} onClick={accept}><CheckCircle2 className="mr-1 size-4" />Accept handoff</Button>}
      {st === "claimed" && conv?.handoff_claimed_by === user?.id && (
        <Button disabled={busy} onClick={() => run(async () => await supabase.from("conversations").update({ handoff_status: "acknowledged" }).eq("id", conv!.id), "Acknowledged.")}><CheckCircle2 className="mr-1 size-4" />Acknowledge</Button>
      )}
    </div>
  );
}
