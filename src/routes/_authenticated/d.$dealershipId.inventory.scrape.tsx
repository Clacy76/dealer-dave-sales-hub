import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Globe, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/use-workspace";
import { locationsQuery } from "@/lib/queries";
import { canEditInventory } from "@/lib/inventory/queries";
import { autoMap, downloadText, sha256, validateRows } from "@/lib/inventory/csv";
import { SCRAPE_COLUMNS, toCsv } from "@/lib/inventory/scrape";
import { scrapeDealerInventory } from "@/lib/inventory/scrape.functions";
import { pageMeta } from "@/lib/route-meta";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory/scrape")({
  head: () => pageMeta("Scrape website inventory — DealerIQ", "Read a dealership's public website inventory, review it, then import safely."),
  component: ScrapePage,
});

type Result = { rows: string[][]; rawCount: number; pages: { url: string; found: number; error?: string }[]; credits: number; host: string };

function ScrapePage() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  const { data: locations = [] } = useQuery(locationsQuery(dealershipId));
  const scrape = useServerFn(scrapeDealerInventory);
  const qc = useQueryClient(); const nav = useNavigate();
  const [urls, setUrls] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [locationId, setLocationId] = useState("");
  const headers = [...SCRAPE_COLUMNS] as string[];
  const mapping = useMemo(() => autoMap(headers), []); // eslint-disable-line react-hooks/exhaustive-deps
  const validated = useMemo(() => validateRows(result?.rows ?? [], mapping), [result, mapping]);

  if (!canEditInventory(roles)) return <p>Only owners, sales managers and inventory staff can scrape inventory.</p>;

  async function run() {
    const list = urls.map((u) => u.trim()).filter(Boolean);
    if (!list.length) { toast.error("Enter the dealership's inventory page address"); return; }
    setBusy(true); setResult(null);
    try {
      const r = await scrape({ data: { dealershipId, urls: list } });
      if (!r.ok) { toast.error(r.error); return; }
      setResult({ ...r, host: new URL(list[0]!).hostname });
      if (!r.rows.length) toast.warning("No vehicles with a VIN or stock number were found on those pages.");
    } catch { toast.error("Couldn't read the website. Try again."); } finally { setBusy(false); }
  }

  async function commit() {
    if (!result) return;
    setBusy(true);
    const csv = toCsv(result.rows);
    const { error } = await supabase.rpc("commit_inventory_import", {
      _dealership_id: dealershipId, _location_id: (locationId || null) as string,
      _file_name: `website:${result.host}`, _file_sha256: await sha256(csv), _mode: "upsert",
      _mapping: Object.fromEntries(Object.entries(mapping).map(([k, i]) => [k, headers[i as number]])),
      _rows: validated.valid, _errors: validated.errors, _total_rows: result.rows.length,
    });
    setBusy(false);
    if (error) { toast.error(`Import failed, nothing was changed: ${error.message}`); return; }
    qc.invalidateQueries({ queryKey: ["vehicles", dealershipId] });
    qc.invalidateQueries({ queryKey: ["inventory-imports", dealershipId] });
    toast.success("Website inventory imported");
    nav({ to: "/d/$dealershipId/inventory/imports", params: { dealershipId } });
  }

  return <>
    <PageHeader title="Scrape website inventory" description="Read the vehicles on a dealership's public website. Nothing changes until you review and confirm."
      action={<Link to="/d/$dealershipId/inventory" params={{ dealershipId }} className="text-sm text-primary hover:underline">Back to inventory</Link>} />
    <section className="space-y-6">
      <div className="rounded-lg border bg-card p-4">
        <h2 className="text-sm font-semibold">1. Inventory page addresses</h2>
        <p className="mb-3 text-xs text-muted-foreground">Paste the website's inventory listing page. Add up to 5 pages (for example page 2, page 3) if the site splits its list.</p>
        <div className="space-y-2">{urls.map((u, i) => <div key={i} className="flex gap-2">
          <Input type="url" placeholder="https://www.dealer.com/used-inventory" value={u} aria-label={`Inventory page ${i + 1}`} onChange={(e) => setUrls((x) => x.map((v, j) => (j === i ? e.target.value : v)))} />
          {urls.length > 1 && <Button variant="ghost" size="icon" aria-label="Remove page" onClick={() => setUrls((x) => x.filter((_, j) => j !== i))}><Trash2 /></Button>}
        </div>)}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {urls.length < 5 && <Button variant="outline" onClick={() => setUrls((x) => [...x, ""])}><Plus />Add page</Button>}
          <Button disabled={busy} onClick={run}><Globe />{busy && !result ? "Reading website…" : "Scrape website"}</Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Each page uses a small amount of your workspace credits. Only vehicles showing a VIN or stock number can be imported; nothing is guessed.</p>
      </div>
      {result && <div className="rounded-lg border bg-card p-4">
        <h2 className="text-sm font-semibold">2. Review</h2>
        <ul className="my-2 text-xs text-muted-foreground">{result.pages.map((p) => <li key={p.url}>{p.url} — {p.error ? <span className="text-destructive">{p.error}</span> : `${p.found} vehicles found`}</li>)}</ul>
        <p className="text-sm"><b>{validated.valid.length}</b> ready · <span className="text-destructive">{validated.errors.length} with problems (skipped)</span> · {result.rawCount - result.rows.length} without VIN/stock or duplicate (skipped)</p>
        {validated.errors.slice(0, 5).map((e) => <p key={`${e.row}-${e.field}`} className="text-xs text-destructive">Row {e.row}: {e.message}</p>)}
        <div className="mt-3 max-h-96 overflow-auto"><table className="w-full text-xs"><thead><tr className="text-left">{headers.map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
          <tbody>{result.rows.slice(0, 50).map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className="p-1">{c}</td>)}</tr>)}</tbody></table></div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">Location for new vehicles<select className="ml-2 h-9 rounded-md border bg-background px-2" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">All locations / none</option>{locations.map((l: { id: string; name: string }) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <Button variant="outline" onClick={() => downloadText(`${result.host}-inventory.csv`, toCsv(result.rows))}>Download CSV</Button>
          <Button disabled={busy || !validated.valid.length} onClick={commit}>Import {validated.valid.length} vehicles</Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Adds new vehicles and updates matching ones. Vehicles not on the website are left alone — never deleted or marked sold.</p>
      </div>}
    </section>
  </>;
}
