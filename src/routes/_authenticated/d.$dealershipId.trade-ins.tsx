import { createFileRoute } from "@tanstack/react-router";
import { isDealerOwner } from "@/lib/team/roles";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { teamQuery } from "@/lib/queries";
import { shotLabel, TRADE_DISCLAIMER } from "@/lib/consumer/trade-in";
import { TradeInCamera } from "@/components/consumer/TradeInCamera";
import { Camera } from "lucide-react";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/trade-ins")({
  head: () => pageMeta("Trade-In Intake — DealerIQ", "Review shopper trade-in photo packets sent to your appraisal team."),
  component: TradeIns,
});

const STATUS = { new: "New", reviewing: "Reviewing", appraisal_scheduled: "Appraisal scheduled", closed: "Closed" } as const;
type Status = keyof typeof STATUS;
type Row = { id: string; created_at: string; status: string; assigned_to: string | null; staff_note: string | null; contact: Partial<Record<'name' | 'phone' | 'email', string>>; vehicle: Partial<Record<'vin' | 'year' | 'make' | 'model' | 'trim' | 'mileage' | 'color' | 'body' | 'engine' | 'vinSource' | 'vinDecoded', string>>; disclosures: Partial<Record<'keys' | 'title' | 'lender' | 'payoff' | 'accidents' | 'accidentDetail' | 'warningLights' | 'mechanical' | 'modifications' | 'smoked' | 'notes', string>> & { followUps?: { shot: string; kind: string; where: string; status: string; dismissReason: string | null }[] }; condition_notes: { summary?: string; visibleDamage?: { shot: string; description: string }[]; odometerReading?: string | null; warningLightsVisible?: string[]; limitations?: string[] } | null; shots: { shot: string; photos: number; skipped: string | null; flagged?: string | null }[]; source?: string; photo_paths: string[]; consent_text: string; consented_at: string };

function TradeIns() {
  const { dealershipId } = Route.useParams();
  const { user, roles, dealership } = useWorkspace(dealershipId);
  const [walk, setWalk] = useState(false);
  const owner = isDealerOwner(roles), manager = isManager(roles);
  const qc = useQueryClient();
  const enabled = useQuery({ queryKey: ["trade-in-enabled", dealershipId], queryFn: async () => (await supabase.from("dealerships").select("trade_in_intake_enabled").eq("id", dealershipId).maybeSingle()).data?.trade_in_intake_enabled ?? false });
  const list = useQuery({ queryKey: ["trade-ins", dealershipId], queryFn: async () => { const { data, error } = await supabase.from("trade_in_submissions").select("*").eq("dealership_id", dealershipId).order("created_at", { ascending: false }).limit(100); if (error) throw error; return data as unknown as Row[]; } });
  const team = useQuery(teamQuery(dealershipId));
  const [open, setOpen] = useState<string | null>(null);
  const name = (id: string | null) => id ? (team.data?.find(m => m.user_id === id)?.profile?.full_name || team.data?.find(m => m.user_id === id)?.profile?.email || "Team member") : "Unassigned";

  async function toggle(v: boolean) {
    const { error } = await supabase.rpc("set_trade_in_intake", { _d: dealershipId, _enabled: v });
    if (error) toast.error(error.message); else { toast.success(v ? "Shoppers can now send trade-in photos to you." : "Trade-in intake paused."); qc.invalidateQueries({ queryKey: ["trade-in-enabled", dealershipId] }); }
  }
  async function update(id: string, patch: { status?: Status; assigned_to?: string | null; staff_note?: string }) {
    const { error } = await supabase.from("trade_in_submissions").update(patch).eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["trade-ins", dealershipId] });
  }

  return <>
    <PageHeader title="Trade-In Intake" description="Photo packets shoppers chose to send to your appraisal team. Never quote a value before seeing the vehicle." />
    <div className="mb-6"><Button className="h-12" variant={walk ? "outline" : "default"} onClick={() => { setWalk(w => !w); if (walk) void qc.invalidateQueries({ queryKey: ["trade-ins", dealershipId] }); }}><Camera />{walk ? "Close walkaround" : "Start a trade walkaround"}</Button>
      {walk && <div className="mt-4 max-w-xl rounded-md border border-border p-4"><TradeInCamera principal={null} user={{ id: user.id, email: user.email ?? null }} staff={{ dealershipId, dealerName: dealership?.name ?? "this dealership", staffName: user.email ?? "staff member" }} /></div>}</div>
    <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border-y border-border py-4">
      <div><p className="font-semibold">Accept trade-in photos from shoppers</p><p className="text-sm text-muted-foreground">When on, your dealership's name appears in the shopper app's trade-in picker. Owners only.</p></div>
      <Switch checked={!!enabled.data} disabled={!owner || enabled.isLoading} onCheckedChange={v => void toggle(v)} aria-label="Accept trade-in photos" />
    </section>
    {list.isLoading ? <p className="text-muted-foreground">Loading…</p> : !list.data?.length ? <p className="py-10 text-center text-muted-foreground">No trade-in packets yet.</p> :
      <ul className="divide-y divide-border border-y border-border">{list.data.map(r => <li key={r.id} className="py-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === r.id ? null : r.id)}>
            <p className="font-semibold">{[r.vehicle.year, r.vehicle.make, r.vehicle.model, r.vehicle.trim].filter(Boolean).join(" ")} · {r.vehicle.mileage ? `${Number(r.vehicle.mileage).toLocaleString()} mi` : "mileage n/a"}</p>
            <p className="text-sm text-muted-foreground">{r.source === "staff" ? "Staff walkaround · " : "Shopper · "}{r.contact.name} · {new Date(r.created_at).toLocaleString()} · {r.photo_paths.length} photos · {name(r.assigned_to)}</p>
          </button>
          <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={r.status} onChange={e => void update(r.id, { status: e.target.value as Status })} aria-label="Status">{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {manager ? <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={r.assigned_to ?? ""} onChange={e => void update(r.id, { assigned_to: e.target.value || null })} aria-label="Assign">{<option value="">Unassigned</option>}{team.data?.filter(m => m.active).map(m => <option key={m.user_id} value={m.user_id}>{m.profile?.full_name || m.profile?.email}</option>)}</select>
            : !r.assigned_to && <Button size="sm" variant="outline" onClick={() => void update(r.id, { assigned_to: user.id })}>Take it</Button>}
        </div>
        {open === r.id && <Detail row={r} onNote={n => void update(r.id, { staff_note: n })} />}
      </li>)}</ul>}
  </>;
}

function Detail({ row, onNote }: { row: Row; onNote: (n: string) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({}), [note, setNote] = useState(row.staff_note ?? "");
  useEffect(() => { void supabase.storage.from("trade-in-photos").createSignedUrls(row.photo_paths, 3600).then(({ data }) => setUrls(Object.fromEntries((data ?? []).flatMap(d => d.signedUrl ? [[d.path ?? "", d.signedUrl] as const] : [])))); }, [row.photo_paths]);
  const x = row.disclosures, label = shotLabel;
  return <div className="mt-4 space-y-4">
    <p className="rounded-md border border-warning bg-warning/10 p-3 text-sm">{TRADE_DISCLAIMER}</p>
    <div className="grid gap-4 text-sm sm:grid-cols-2">
      <div><h3 className="font-semibold">Contact</h3><p>{row.contact.name}</p>{row.contact.phone && <p><a className="text-primary underline" href={`tel:${row.contact.phone}`}>{row.contact.phone}</a></p>}{row.contact.email && <p><a className="text-primary underline" href={`mailto:${row.contact.email}`}>{row.contact.email}</a></p>}<p className="mt-2 text-xs text-muted-foreground">Consented {new Date(row.consented_at).toLocaleString()}: “{row.consent_text}”</p></div>
      <div><h3 className="font-semibold">Vehicle & self-reported answers</h3><p>VIN: {row.vehicle.vin || "not provided"}{row.vehicle.vinSource ? ` (${{ barcode: "barcode scan, confirmed", ocr: "plate photo, confirmed", voice: "spoken, confirmed", manual: "typed", none: "no VIN" }[row.vehicle.vinSource] ?? row.vehicle.vinSource})` : ""}{row.vehicle.vinDecoded === "nhtsa" ? " · NHTSA decoded" : ""} · Color: {row.vehicle.color || "—"}</p>{(row.vehicle.body || row.vehicle.engine) && <p>{[row.vehicle.body, row.vehicle.engine].filter(Boolean).join(" · ")}</p>}<p>Keys: {x.keys || "—"} · Title: {x.title || "—"}{x.lender ? ` · Lender: ${x.lender}` : ""}{x.payoff ? ` · Payoff (owner estimate): ${x.payoff}` : ""}</p><p>Accidents: {x.accidents || "—"}{x.accidentDetail ? ` — ${x.accidentDetail}` : ""}</p>{x.warningLights && <p>Warning lights: {x.warningLights}</p>}{x.mechanical && <p>Known issues: {x.mechanical}</p>}{x.modifications && <p>Modifications: {x.modifications}</p>}{x.smoked && <p>Smoked in: {x.smoked}</p>}</div>
    </div>
    {row.condition_notes?.summary && <div className="text-sm"><h3 className="font-semibold">AI visible-condition notes (not a valuation)</h3><p>{row.condition_notes.summary}</p>{row.condition_notes.odometerReading && <p>Odometer read from photo: {row.condition_notes.odometerReading}</p>}<ul className="list-disc pl-5">{row.condition_notes.visibleDamage?.map((d, i) => <li key={i}>{label(d.shot)}: {d.description}</li>)}</ul></div>}
    {x.notes && <p className="text-sm"><span className="font-semibold">Notes: </span>{x.notes}</p>}
    {row.shots.some(s => s.flagged) && <p className="text-sm text-warning">Kept despite quality warnings: {row.shots.filter(s => s.flagged).map(s => `${label(s.shot)} — ${s.flagged}`).join("; ")}</p>}
    {!!x.followUps?.length && <div className="text-sm"><h3 className="font-semibold">Photo-check close-up requests (possible, unconfirmed)</h3><ul className="list-disc pl-5">{x.followUps.map((f, i) => <li key={i}>{label(f.shot)}: {f.kind.replace(/_/g, " ")} — {f.where} · {f.status === "dismissed" ? `dismissed (${f.dismissReason})` : f.status === "done" ? "close-up taken" : "not taken"}</li>)}</ul></div>}
    {row.shots.some(s => s.skipped) && <p className="text-sm">Skipped: {row.shots.filter(s => s.skipped).map(s => `${label(s.shot)} (${s.skipped})`).join(", ")}</p>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{row.photo_paths.map(p => <a key={p} href={urls[p]} target="_blank" rel="noreferrer" className="block"><img src={urls[p]} alt={label(p.split("/").pop()!.replace(/-\d+\.jpg$/, ""))} className="aspect-[4/3] w-full rounded-md bg-muted object-cover" /><span className="text-xs text-muted-foreground">{label(p.split("/").pop()!.replace(/-\d+\.jpg$/, ""))}</span></a>)}</div>
    <div className="flex gap-2"><textarea className="min-h-20 flex-1 rounded-md border border-input bg-background p-2 text-sm" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder="Appraisal team note (internal)" /><Button variant="outline" onClick={() => onNote(note)}>Save note</Button></div>
  </div>;
}
