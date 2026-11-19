import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Copy, ExternalLink, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { VehicleQrDialog } from "@/components/inventory/VehicleQrDialog";
import { vehicleQrState } from "@/lib/qr/vehicle-qr";
import { resolveQr } from "@/lib/qr/resolve.functions";
import { DaveVoiceSettingsPanel } from "@/components/dave/DaveVoiceSettingsPanel";
import { qrVehicleDetails, qrTestAccess } from "@/lib/qr/vehicle-public.functions";
import { startDaveSession, daveTurn } from "@/lib/dave/agent.functions";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/test-dave")({
  head: () => pageMeta("Test D.A.I.V.E. — DealerIQ", "Staff test mode for real vehicle QR codes and D.A.I.V.E. conversations."),
  component: Page,
});

type Check = { name: string; ok: boolean; detail: string };
function Page() {
  const { dealershipId } = Route.useParams();
  const { roles, dealership } = useWorkspace(dealershipId) as any;
  const q = useQuery({ queryKey: ["test-dave-vehicles", dealershipId], queryFn: async () => {
    const { data, error } = await supabase.from("vehicles").select("id, public_token, year, make, model, trim_level, stock_number, vin, price, status").eq("dealership_id", dealershipId).eq("status", "available").not("public_token", "is", null).order("created_at", { ascending: false }).limit(6);
    if (error) throw error; return data ?? [];
  } });
  const access = useServerFn(qrTestAccess), start = useServerFn(startDaveSession), turn = useServerFn(daveTurn);
  const [checks, setChecks] = useState<Check[]>([]), [running, setRunning] = useState(false);
  if (!isManager(roles)) return <Denied message="Only owners and store admins can use Test D.A.I.V.E." />;
  const vehicles = q.data ?? [];
  async function run() {
    setRunning(true); const out: Check[] = []; const push = (c: Check) => { out.push(c); setChecks([...out]); };
    for (const v of vehicles.slice(0, 3)) {
      const t = v.public_token!; const label = `${v.year} ${v.make} ${v.model} (${v.stock_number ?? "no stock #"})`;
      const st = vehicleQrState(t); push({ name: `QR link · ${label}`, ok: st.kind === "ready", detail: st.kind === "ready" ? st.url : st.reasons.join(" ") });
      const r = await resolveQr({ data: { token: t } }).catch(() => null);
      push({ name: `Scan opens correct dealer & vehicle · ${label}`, ok: !!r?.found && r.title.includes(String(v.model)) && r.dealer === dealership?.name, detail: r ? `${r.dealer} · ${r.title}` : "No response" });
      const d = await qrVehicleDetails({ data: { token: t } }).catch(() => null);
      push({ name: `Real stock details · ${label}`, ok: !!d && d.stock === v.stock_number, detail: d ? `Stock ${d.stock ?? "—"} · ${d.mileage ?? "no"} mi · price ${d.price ?? "hidden/unset"} · ${d.photos.length} approved photos · ${d.options.length} options` : "Missing" });
    }
    const bad = await resolveQr({ data: { token: "zzzzzzzzzzzzzzzz" } }).catch(() => null);
    push({ name: "Invalid code is safely rejected", ok: !!bad && !bad.found, detail: bad?.found ? "Unexpectedly found" : "Shows 'not recognised'" });
    const first = vehicles[0];
    if (first?.public_token) {
      const a = await access({ data: { token: first.public_token } }).catch(() => null);
      push({ name: "Staff test access limited to this dealership", ok: !!a && a.dealershipId === dealershipId, detail: a ? "Granted for own dealership" : "Denied" });
      if (a) try {
        const s = await start({ data: { dealershipId, vehicleId: a.vehicleId, versionId: a.versionId, language: "en" } });
        const r1 = await turn({ data: { sessionId: s.sessionId, message: "Is this one still available and what's the price?", createTestLead: false } });
        const nums = (r1.reply.match(/\$\s?[\d,]+/g) ?? []).map((x) => Number(x.replace(/[^\d]/g, "")));
        const okPrice = nums.every((n) => n === Number(first.price));
        push({ name: "D.A.I.V.E. answers with this vehicle, no invented price", ok: okPrice && r1.reply.length > 0, detail: r1.reply.slice(0, 220) });
        push({ name: "D.A.I.V.E. never claims approval", ok: !/\b(you('re| are) approved|pre-?approved|guaranteed approval)\b/i.test(r1.reply), detail: "Checked reply wording" });
        const s2 = await start({ data: { dealershipId, vehicleId: a.vehicleId, versionId: a.versionId, language: "es" } });
        const r2 = await turn({ data: { sessionId: s2.sessionId, message: "Hola, quiero saber más de este carro", createTestLead: false } });
        push({ name: "Spanish conversation", ok: r2.language === "es", detail: r2.reply.slice(0, 220) });
      } catch (e) { push({ name: "D.A.I.V.E. conversation", ok: false, detail: e instanceof Error ? e.message : "Failed" }); }
    }
    setRunning(false);
  }
  return <>
    <PageHeader eyebrow="D.A.I.V.E." title="Test D.A.I.V.E." description="Scan these real vehicle codes with your phone while signed in as a manager to talk to D.A.I.V.E. in test mode. Customers can talk to D.A.I.V.E. by text or voice." />
    <p className="mb-4 rounded-md border border-warning bg-warning/10 p-3 text-sm">Customer chat is on for anyone who scans (on the published site). Follow-up sending stays switched off; nobody is texted or emailed automatically.</p>
    <DaveVoiceSettingsPanel />
    {q.isLoading ? <p role="status">Loading vehicles…</p> : !vehicles.length ? <p className="text-sm text-muted-foreground">No available vehicles with QR codes yet. Import inventory first.</p> :
    <div className="grid gap-3 md:grid-cols-2">{vehicles.map((v) => { const st = vehicleQrState(v.public_token); const url = st.kind === "ready" ? st.url : null; return <article key={v.id} className="rounded-md border border-border bg-card p-4">
      <h3 className="font-semibold">{v.year} {v.make} {v.model} {v.trim_level ?? ""}</h3><p className="text-xs text-muted-foreground">Stock {v.stock_number ?? "—"} · VIN {v.vin ?? "—"}</p>
      <p className="mt-2 break-all text-xs">{url ?? "QR blocked"}</p>
      <div className="mt-3 flex flex-wrap gap-2"><VehicleQrDialog vehicle={v} dealerName={dealership?.name} label="QR · print · download" />
        {url && <><Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"))}><Copy className="size-4" />Copy link</Button>
        <Button size="sm" variant="outline" asChild><a href={`/v/${v.public_token}?src=test`} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Open here</a></Button></>}</div></article>; })}</div>}
    <section className="mt-6"><div className="flex items-center justify-between gap-3"><h2 className="font-display text-lg font-semibold">Automated smoke test</h2><Button onClick={run} disabled={running || !vehicles.length}><PlayCircle className="size-4" />{running ? "Running…" : "Run checks"}</Button></div>
      <p className="mt-1 text-xs text-muted-foreground">Uses the first 3 vehicles. Creates D.A.I.V.E. test sessions only — no leads, no messages.</p>
      {checks.length > 0 && <ul className="mt-3 space-y-2">{checks.map((c, i) => <li key={i} className="rounded-md border border-border p-2 text-sm"><span className={c.ok ? "font-bold text-primary" : "font-bold text-destructive"}>{c.ok ? "PASS" : "FAIL"}</span> {c.name}<p className="text-xs text-muted-foreground break-words">{c.detail}</p></li>)}</ul>}
      {checks.length > 0 && !running && <p className="mt-2 text-sm font-semibold">{checks.filter((c) => c.ok).length}/{checks.length} passed</p>}
    </section>
  </>;
}
