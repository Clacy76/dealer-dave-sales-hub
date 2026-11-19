import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { useAssistantFocus, AskAssistantButton } from "@/components/assistant/AssistantDock";
import { HandoffControls } from "@/components/crm/HandoffControls";
import { CHANNELS, conversationsQuery, customerName, label, messagesQuery } from "@/lib/crm/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/conversations")({
  head: () => pageMeta("Conversations — DealerIQ Sales Hub", "Customer conversation inbox with history, notes and staff takeover."),
  validateSearch: (search: Record<string, unknown>): { conversation?: string } => ({ ...(typeof search["conversation"] === "string" && /^[0-9a-f-]{36}$/i.test(search["conversation"]) ? { conversation: search["conversation"] } : {}) }),
  component: Inbox,
});

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const KIND_STYLE: Record<string, string> = {
  customer: "bg-muted", staff: "bg-primary/10 ml-auto", dave: "bg-accent ml-auto", note: "bg-secondary border border-dashed", system: "text-center text-xs text-muted-foreground mx-auto",
};

function Inbox() {
  const { dealershipId } = Route.useParams();
  const { user } = useWorkspace(dealershipId);
  const { conversation } = Route.useSearch();
  const qc = useQueryClient();
  const convs = useQuery(conversationsQuery(dealershipId));
  const team = useQuery(teamQuery(dealershipId));
  const [filter, setFilter] = useState("open");
  const [selected, setSelected] = useState<string | null>(conversation ?? null);
  useEffect(() => { if (conversation) setSelected(conversation); }, [conversation]);
  const list = (convs.data ?? []).filter((c) => filter === "all" || c.status === filter || (filter === "mine" && c.assigned_to === user.id));
  const current = (convs.data ?? []).find((c) => c.id === selected) ?? null;
  useAssistantFocus(current ? { type: "conversation", id: current.id, label: "Selected conversation" } : null);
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
        Texting and email are not connected yet. Messages here are logged by your team. Nothing is sent to the customer from this page. D.A.I.V.E.'s automatic replies are not switched on.
      </AlertDescription></Alert>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="rounded-lg border bg-card">
          <div className="flex gap-1 border-b p-2">
            {["open", "waiting", "closed", "mine", "all"].map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "default" : "ghost"} onClick={() => setFilter(f)}>{label(f)}</Button>
            ))}
          </div>
          <ul className="max-h-[70vh] overflow-y-auto">
            {list.map((c) => (
              <li key={c.id}>
                <button onClick={() => setSelected(c.id)} className={`w-full border-b p-3 text-left hover:bg-muted/50 ${selected === c.id ? "bg-muted" : ""}`}>
                  <div className="flex justify-between gap-2"><span className="font-medium">{customerName(c.customer)}</span><span className="text-xs text-muted-foreground">{new Date(c.last_message_at).toLocaleDateString()}</span></div>
                  <div className="mt-1 flex gap-1 text-xs"><Badge variant="outline">{CHANNELS[c.channel]}</Badge>{c.handler === "dave" && <Badge variant="secondary">D.A.I.V.E.</Badge>}</div>
                </button>
              </li>
            ))}
            {!list.length && <li className="p-6 text-center text-sm text-muted-foreground">{convs.isLoading ? "Loading…" : "No conversations here. Adding a lead starts one."}</li>}
          </ul>
        </div>
        {current ? (
          <Thread key={current.id} conv={current} userId={user.id} dealershipId={dealershipId} people={people} onPatch={patch} />
        ) : (
          <div className="grid place-items-center rounded-lg border bg-card p-10 text-muted-foreground">Choose a conversation.</div>
        )}
      </div>
    </>
  );
}

type Conv = Awaited<ReturnType<NonNullable<ReturnType<typeof conversationsQuery>["queryFn"]>>>[number];

function Thread({ conv, userId, dealershipId, people, onPatch }: {
  conv: Conv; userId: string; dealershipId: string;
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
        {conv.handler === "dave"
          ? <Button size="sm" onClick={() => onPatch({ handler: "staff" })}>Take over from D.A.I.V.E.</Button>
          : <Button size="sm" variant="outline" onClick={() => onPatch({ handler: "dave" })} title="D.A.I.V.E. replies are not switched on yet; this only records the handoff.">Hand back to D.A.I.V.E.</Button>}
      </div>
      <div className="flex max-h-[55vh] min-h-64 flex-col gap-2 overflow-y-auto p-4">
        {(msgs.data ?? []).map((m) => (
          <div key={m.id} className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${KIND_STYLE[m.kind]}`}>
            {m.kind !== "system" && <div className="mb-0.5 text-[11px] font-medium text-muted-foreground">
              {m.kind === "customer" ? "Customer (logged)" : m.kind === "note" ? `Internal note · ${author(m.author_id)}` : m.kind === "dave" ? "D.A.I.V.E." : author(m.author_id)} · {new Date(m.created_at).toLocaleString()}
            </div>}
            <div className="whitespace-pre-wrap">{m.body}</div>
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
