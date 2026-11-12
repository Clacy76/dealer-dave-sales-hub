import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { VAUTO_GROUP_ROOFTOPS, assertDistinctRooftopDealers, vautoRooftopSetupSchema, type VAutoRooftopSetup } from "@/lib/feeds/vauto-rooftops";
import { getVAutoRooftopSetups, prepareVAutoRooftop } from "@/lib/feeds/vauto-rooftops.functions";

type Row = Omit<VAutoRooftopSetup, "organization" | "dealershipId"> & { dealershipId: string };
const blankRows = (): Row[] => VAUTO_GROUP_ROOFTOPS.map(storeLabel => ({ storeLabel, dealershipId: "", providerRooftopId: "", format: "pending", transport: "webhook_push", scheduleMinutes: 1440 }));

/** Ready-to-configure group worksheet. Only non-secret, owner-scoped preparation records are saved. */
export function VAutoGroupSetup() {
  const [organization, setOrganization] = useState("");
  const [rows, setRows] = useState<Row[]>(blankRows);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const qc = useQueryClient();
  const prepare = useServerFn(prepareVAutoRooftop);
  const getSetups = useServerFn(getVAutoRooftopSetups);
  const dealers = useQuery({ queryKey: ["vauto-group-dealers"], queryFn: async () => {
    const { data, error } = await supabase.from("dealerships").select("id,name").order("name");
    if (error) throw error; return data ?? [];
  } });
  const selectedIds = rows.map(r => r.dealershipId).filter(Boolean);
  const setups = useQuery({ queryKey: ["vauto-rooftop-setups", ...selectedIds], enabled: selectedIds.length > 0, queryFn: () => getSetups({ data: { dealershipIds: selectedIds } }) });
  const update = (index: number, patch: Partial<Row>) => { setRows(current => current.map((r, i) => i === index ? { ...r, ...patch } : r)); setMessage(""); };

  async function save(index: number) {
    setMessage(""); setBusy(rows[index]!.storeLabel);
    try {
      assertDistinctRooftopDealers(rows);
      const input = vautoRooftopSetupSchema.parse({ ...rows[index]!, organization });
      const result = await prepare({ data: input });
      setMessage(`${input.storeLabel}: preparation saved; authorization ${result.authorization}. No source, credential or import was created.`);
      await qc.invalidateQueries({ queryKey: ["vauto-rooftop-setups"] });
    } catch (e) { setMessage(e instanceof Error ? e.message : "Rooftop preparation was not saved"); }
    finally { setBusy(""); }
  }

  return <section className="mb-8 space-y-4 border-y py-6" aria-label="Multi-rooftop vAuto connection setup">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Dealer group · multi-rooftop vAuto setup</h2><Badge variant="outline">Authorization pending per store</Badge></div>
    <p className="text-sm text-muted-foreground">Prepare Rockwall, Sherman and Volkswagen of Richardson independently. The group name is organizational only; every store uses its own existing dealership ID, provider/rooftop ID, authorization, source, credential, mapping and schedule. Inventory, VIN/stock matching, QR codes and leads never merge across stores.</p>
    <p className="text-sm text-warning">The old July 23 Rockwall/Sherman file is not a complete or authorized sample and is never imported here. No Rockwall/Sherman data is required now.</p>
    <label className="block max-w-xl text-sm">Parent dealer group / organization<Input value={organization} maxLength={160} placeholder="Authorized group name" onChange={e => { setOrganization(e.target.value); setMessage(""); }} /></label>
    <div className="space-y-4">{rows.map((row, index) => {
      const latest = setups.data?.find(s => s.dealershipId === row.dealershipId);
      const otherIds = rows.filter((_, i) => i !== index).map(r => r.dealershipId);
      return <article key={row.storeLabel} className="space-y-3 rounded-lg border p-4" aria-label={`${row.storeLabel} vAuto setup`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{row.storeLabel}</h3><Badge variant="outline">Authorization pending</Badge></div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="text-sm">Existing store record<select aria-label={`${row.storeLabel} dealership`} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={row.dealershipId} onChange={e => update(index, { dealershipId: e.target.value })}><option value="">Not configured yet</option>{dealers.data?.map(d => <option key={d.id} value={d.id} disabled={otherIds.includes(d.id)}>{d.name}</option>)}</select></label>
          <label className="text-sm">vAuto account / rooftop ID<Input value={row.providerRooftopId} maxLength={120} placeholder="Pending authorization" onChange={e => update(index, { providerRooftopId: e.target.value })} /></label>
          <label className="text-sm">Export format<select aria-label={`${row.storeLabel} export format`} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={row.format} onChange={e => update(index, { format: e.target.value as Row["format"] })}><option value="pending">Pending provider confirmation</option><option value="csv">CSV</option><option value="xml">XML</option></select></label>
          <label className="text-sm">Authorized pathway<select aria-label={`${row.storeLabel} pathway`} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={row.transport} onChange={e => update(index, { transport: e.target.value as Row["transport"] })}><option value="webhook_push">Signed HTTPS delivery</option><option value="https_pull">Authorized HTTPS export</option></select></label>
          <label className="text-sm">Independent schedule<select aria-label={`${row.storeLabel} independent schedule`} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={row.scheduleMinutes} onChange={e => update(index, { scheduleMinutes: Number(e.target.value) as Row["scheduleMinutes"] })}><option value={360}>Every 6 hours</option><option value={720}>Every 12 hours</option><option value={1440}>Daily</option></select></label>
        </div>
        {row.dealershipId && <p className="break-all text-xs text-muted-foreground">Store scope: <code>{row.dealershipId}</code>{latest ? ` · Preparation saved ${new Date(latest.createdAt).toLocaleString()} · still authorization pending` : ""}</p>}
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!row.dealershipId || busy === row.storeLabel} onClick={() => void save(index)}>{busy === row.storeLabel ? "Saving…" : "Save authorization-pending setup"}</Button>{row.dealershipId && <Button asChild variant="ghost"><Link to="/d/$dealershipId/integrations" params={{ dealershipId: row.dealershipId }}>Open store source, mapping & sample preview</Link></Button>}</div>
      </article>;
    })}</div>
    {message && <p role="status" className="text-sm">{message}</p>}
    <p className="text-xs text-muted-foreground">Saving records non-secret preparation only. It does not create a feed source, submit a provider request, schedule delivery or import inventory. After each store authorizes vAuto, open its own Integrations page to create the inactive source and review its authorized CSV/XML sample.</p>
  </section>;
}
