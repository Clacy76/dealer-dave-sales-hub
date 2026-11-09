import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, Send, Sparkles, Bell, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { SpotlightPhoto } from "@/components/inventory/SpotlightPhoto";
import { spotlightPhotoCandidates } from "@/lib/inventory/spotlight-photo";
import { executiveRead } from "@/lib/agents/executive.functions";
import { EXECUTIVE_TOOLS, factualAd, resolveVehicles, type InventoryFact } from "@/lib/agents/executive";
import { useOpenExecutiveAssistant } from "./AssistantDock";
import portrait from "@/assets/ai-portrait-closer.jpg";

type Result = Awaited<ReturnType<typeof executiveRead>>;
export function ExecutiveAssistant({ dealershipId }: { dealershipId: string; roles: string[] }) {
  const read = useServerFn(executiveRead);
  const open = useOpenExecutiveAssistant();
  const [message, setMessage] = useState("");
  const [request, setRequest] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [lead, setLead] = useState({ first: "", last: "", email: "", phone: "" });
  const [reviewLead, setReviewLead] = useState(false);
  const waiting = useQuery({
    queryKey: ["executive-waiting", dealershipId], refetchInterval: 30000,
    queryFn: async () => {
      const r = await supabase.from("conversations").select("id, handler, handoff_status, customer:customers(source)").eq("dealership_id", dealershipId).eq("handoff_status", "requested").neq("status", "closed").order("last_message_at", { ascending: false }).limit(20);
      if (r.error) throw r.error;
      return r.data.filter(c => c.handler === "dave" || c.customer?.source === "dave");
    },
  });
  async function send(text = message) {
    if (!text.trim() || busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(""); setRequest(text); setPicked(null); setReviewLead(false); setResult(null);
    const start = new Date(); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1);
    try { setResult(await read({ data: { dealershipId, message: text, dayStart: start.toISOString(), dayEnd: end.toISOString() } })); setMessage(""); }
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
  return <section aria-label="DealerIQ Executive Assistant" className="ai-team-section min-w-0 overflow-hidden border-y border-border">
    <header className="ai-team-heading flex items-center gap-3 px-4 py-3">
      <img src={portrait} width={64} height={64} alt="Illustrated Executive Assistant identity" className="size-14 shrink-0 rounded-full object-cover ring-2 ring-current"/>
      <div className="min-w-0"><h2 className="font-display text-lg font-bold">DealerIQ Executive Assistant</h2><p className="text-xs">Your internal assistant · Dave serves your customers</p></div>
    </header>
    <div className="space-y-4 px-4 py-4">
      {waiting.data?.[0] && <Button asChild variant="outline" className="h-auto min-h-11 w-full justify-start whitespace-normal"><Link to="/d/$dealershipId/conversations" params={{ dealershipId }} search={{ conversation: waiting.data[0].id }}><Bell className="size-4 shrink-0"/>Dave has a customer waiting · Open conversation</Link></Button>}
      {waiting.isError && <p className="text-xs text-muted-foreground">Dave activity unavailable. <Button variant="ghost" size="sm" onClick={() => void waiting.refetch()}>Retry</Button></p>}
      <div className="flex flex-wrap gap-2">{(["inventory", "activity", "marketing", "lead"] as const).map(tool => <Button key={tool} variant="outline" size="sm" disabled={busy} onClick={() => void send(EXECUTIVE_TOOLS[tool].label)}>{EXECUTIVE_TOOLS[tool].label}</Button>)}</div>
      <div aria-live="polite" className="space-y-3">
        {request && <p className="text-sm font-semibold">{request}</p>}
        {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><RefreshCw className="size-4 motion-safe:animate-spin"/>Checking your authorized workspace…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}<Button variant="ghost" size="sm" onClick={() => void send(request)}>Retry</Button></p>}
        {result && ["inventory", "marketing", "qr"].includes(result.tool) && <>
          {result.tool === "qr" && <p className="text-sm">Select an exact vehicle, then review its existing print tools. No print job has been created.</p>}
          {!vehicle && <><p className="text-sm">{result.vehicles.length ? "Choose the exact vehicle; I won't guess a model or photo." : "No authorized inventory is available. No vehicle facts or images have been invented."}</p><div className="flex max-h-48 flex-col gap-1 overflow-y-auto">{(matches.length ? matches : result.vehicles).map(v => <Button key={v.id} variant="ghost" className="h-auto min-h-11 justify-start whitespace-normal text-left" onClick={() => setPicked(v.id)}>{[v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ")} · {v.stock_number ?? "No stock"}</Button>)}</div>{result.vehicles.length === 500 && <p className="text-xs text-muted-foreground">Showing the latest 500 vehicles; use Inventory for a full search.</p>}</>}
          {vehicle && vehiclePreview(vehicle)}
        </>}
        {result?.tool === "activity" && <><p className="text-xs text-muted-foreground">Live authorized open conversations; only Dave-sourced customers are labeled Dave.</p>{result.conversations.map(c => <Button key={c.id} asChild variant="ghost" className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"><Link to="/d/$dealershipId/conversations" params={{ dealershipId }} search={{ conversation: c.id }}>{c.customer?.first_name ?? "Customer"} {c.customer?.last_name} · {c.customer?.source === "dave" ? "Dave customer" : c.channel} · {c.handoff_status === "requested" ? "Waiting for a person" : c.status}<ArrowUpRight className="size-4 shrink-0"/></Link></Button>)}{!result.conversations.length && <p className="text-sm">No open conversations are visible to your account.</p>}</>}
        {result?.tool === "appointments" && <>{result.appointments.map(a => <p key={a.id} className="text-sm">{a.customer?.first_name ?? "Customer"} {a.customer?.last_name} · {a.kind.replace(/_/g, " ")} · {new Date(a.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {a.status}</p>)}{!result.appointments.length && <p className="text-sm">No appointments today in your current device timezone.</p>}</>}
        {result?.tool === "pipeline" && <><p className="text-sm">Visible customer pipeline ({result.customers.length}{result.customers.length === 500 ? " most recent" : ""} leads)</p><div className="flex flex-wrap gap-4 text-sm">{[...new Set(result.customers.map(c => c.status))].map(status => <p key={status}>{status}: <strong>{result.customers.filter(c => c.status === status).length}</strong></p>)}</div></>}
        {result?.tool === "lead" && <><form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); setReviewLead(true); }}>
          {(["first", "last", "email", "phone"] as const).map(field => <label key={field} className="space-y-1 text-xs font-medium">{field === "first" ? "First name" : field === "last" ? "Last name" : field === "email" ? "Email" : "Phone"}<Input type={field === "email" ? "email" : "text"} required={field === "first"} value={lead[field]} maxLength={field === "email" ? 200 : 80} onChange={e => { setLead({ ...lead, [field]: e.target.value }); setReviewLead(false); }}/></label>)}
          <Button type="submit" variant="outline" className="sm:col-span-2">Preview lead</Button></form>
          {reviewLead && <div className="border-s-2 border-primary pl-3"><p className="text-sm font-semibold">{lead.first} {lead.last}</p><p className="break-words text-sm">{lead.email} {lead.phone}</p><p className="mt-2 text-xs text-muted-foreground">Not saved · No contact consent recorded. Confirmation and atomic duplicate-safe creation are blocked until an isolated staging database is approved; this shared workspace will not receive assistant-created customers.</p><Button disabled size="sm" className="mt-2">Confirm creation · Blocked</Button></div>}</>}
        {result && ["followup", "schedule"].includes(result.tool) && <><p className="text-sm">Choose the exact customer to review {result.tool === "schedule" ? "a test drive" : "follow-up"}; nothing has been sent or scheduled.</p>{result.customers.filter(c => request.toLowerCase().includes(c.first_name.toLowerCase())).map(c => <Button asChild key={c.id} variant="outline" size="sm"><Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: c.id }}>{c.first_name} {c.last_name}<ArrowUpRight className="size-4"/></Link></Button>)}<Button asChild variant="outline" size="sm"><Link to="/d/$dealershipId/leads" params={{ dealershipId }}>Review customer list<ArrowUpRight className="size-4"/></Link></Button></>}
        {result?.tool === "unavailable" && <p className="text-sm">That action isn't enabled here. I can look up inventory, review customer activity, show appointments, summarize your pipeline or prepare an ad draft. Publishing, outbound contact, payments, deletes and credit decisions are unavailable.</p>}
      </div>
      <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
        <Textarea aria-label="Message Executive Assistant" placeholder="What can I help you with?" rows={2} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} className="min-w-0 flex-1"/>
        <Button type="submit" disabled={busy || !message.trim()} aria-label="Send to Executive Assistant" className="size-11 shrink-0 p-0"><Send className="size-4"/></Button>
      </form>
      <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Availability & limits</summary><div className="mt-2 space-y-2"><p>Read-only lookups and factual drafts are ready. No provider calls or metered AI spend are incurred by these tools. Voice, corporate quotas and enable/disable enforcement are not configured. Lead writes require isolated staging and an audited atomic action; no automatic retries of customer writes.</p><p>Illustrated identity, not real staff. No customer contact or publication occurs here.</p><Button variant="ghost" size="sm" disabled={!open} onClick={() => open?.()}><Sparkles className="size-4"/>Open existing assistant chat</Button></div></details>
    </div>
  </section>;
}