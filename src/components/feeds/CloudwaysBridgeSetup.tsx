import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { IMPORT_FIELDS } from "@/lib/inventory/csv";
import { autoMapFeed, mappingToNames, parseFeed } from "@/lib/feeds/parse";
import { reviewInventorySnapshot, SNAPSHOT_MAX_BYTES } from "@/lib/feeds/snapshot";
import { getStagedFeedStatus, saveStagedFeedReview } from "@/lib/feeds/staged-feed.functions";

type SourceOption = { id: string; name: string; transport: string; status: string };
type Review = ReturnType<typeof reviewInventorySnapshot>;
const fields = IMPORT_FIELDS.filter(f => !["external_vehicle_id", "external_dealer_id", "original_vehicle_url"].includes(f.key));

/** Owner-only mapping review. CSV rows stay local; only headers and mapping configuration are saved. */
export function CloudwaysBridgeSetup({ dealershipId, sources, onChanged }: { dealershipId: string; sources: SourceOption[]; onChanged: () => void }) {
  const pushSources = sources.filter(s => s.transport === "webhook_push");
  const [sourceId, setSourceId] = useState("");
  const selected = sourceId || pushSources[0]?.id || "";
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [photoColumn, setPhotoColumn] = useState("");
  const [dealerId, setDealerId] = useState("HiLineMotors");
  const [modified, setModified] = useState("");
  const [minRows, setMinRows] = useState("1");
  const [maxMissing, setMaxMissing] = useState("20");
  const [fullConfirmed, setFullConfirmed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [photosAuthorized, setPhotosAuthorized] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const qc = useQueryClient();
  const getStatus = useServerFn(getStagedFeedStatus);
  const saveReview = useServerFn(saveStagedFeedReview);
  const status = useQuery({
    queryKey: ["staged-feed-status", selected], enabled: Boolean(selected),
    queryFn: () => getStatus({ data: { sourceId: selected, dealershipId } }),
  });

  async function createDraft() {
    setBusy(true); setMessage("");
    const { data, error } = await supabase.from("feed_sources").insert({
      dealership_id: dealershipId, name: "DealerSync Cloudways bridge", provider: "custom", transport: "webhook_push",
      format: "csv", auth_type: "none", schedule_minutes: 1440, import_mode: "snapshot", mapping: {},
    } as never).select("id").single();
    setBusy(false);
    if (error) return setMessage(`Draft was not created: ${error.message}`);
    setSourceId(data.id); onChanged(); setMessage("Draft created. Review an authorized local CSV next; it is not active.");
  }

  async function choose(next: File | null) {
    setFile(next); setReview(null); setMessage("");
    if (!next) return;
    if (next.size > SNAPSHOT_MAX_BYTES) return setMessage("CSV exceeds 15 MB.");
    try {
      const parsed = parseFeed(await next.text(), "csv");
      setHeaders(parsed.headers);
      setMapping(mappingToNames(autoMapFeed(parsed.headers), parsed.headers));
      setPhotoColumn(parsed.headers.find(h => /photo|image|picture|img/i.test(h)) ?? "");
    } catch (e) { setHeaders([]); setMapping({}); setMessage(e instanceof Error ? e.message : "CSV could not be parsed"); }
  }

  async function runReview() {
    if (!file || !headers.length) return setMessage("Choose an authorized DealerSync CSV first.");
    if (!modified) return setMessage("Enter the server file's last-modified time.");
    if (!fullConfirmed || !consent) return setMessage("Confirm full-active scope and authorization before review.");
    setBusy(true); setMessage(""); setReview(null);
    try {
      const { data, error } = await supabase.from("vehicles").select("vin, stock_number, price, status").eq("dealership_id", dealershipId).limit(5000);
      if (error) throw new Error("Saved inventory could not be read for comparison");
      const result = reviewInventorySnapshot(await file.text(), {
        dealershipId, provider: "DealerSync", fileName: "dealersync-dealeriq.csv", providerDealerId: dealerId.trim(),
        mapping, imageColumn: photoColumn, minRows: Number(minRows), maxMissingPercent: Number(maxMissing),
        fullSnapshotConfirmed: true, consent: true, photosAuthorized,
      }, data ?? [], new Date(modified).toISOString());
      setReview(result);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Review failed"); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!review?.snapshotValidated) return setMessage("A clean local review is required before saving mapping.");
    setBusy(true); setMessage("");
    try {
      await saveReview({ data: {
        sourceId: selected, dealershipId, provider: "DealerSync", providerDealerId: dealerId.trim(),
        fileName: "dealersync-dealeriq.csv", headers, mapping, imageColumn: photoColumn,
        minRows: Number(minRows), maxMissingPercent: Number(maxMissing), fullSnapshotConfirmed: true,
        consent: true, photosAuthorized,
      } });
      setMessage("Owner mapping review saved as INACTIVE. No delivery or import is enabled.");
      await qc.invalidateQueries({ queryKey: ["staged-feed-status", selected] }); onChanged();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Mapping review was not saved"); }
    finally { setBusy(false); }
  }

  const activation = status.data?.activation as { active?: boolean; reviewed_at?: string } | null;
  return <section className="mb-8 min-w-0 space-y-4 border-y py-6" aria-label="Cloudways read-only bridge">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Cloudways read-only bridge</h2><span className="text-sm text-warning">Staging code · Activation locked</span></div>
    <p className="text-sm text-muted-foreground">A separate PHP CLI job reads only the completed CSV and signs its exact bytes. It does not modify DealerSync, DealerIQ 1, the source CSV, QXO/SRS/ABC, or use Google Drive.</p>
    {!pushSources.length ? <Button disabled={busy} onClick={createDraft}>Create inactive DealerSync bridge draft</Button> : <>
      <label className="block max-w-xl text-sm">Bridge source<select className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={selected} onChange={e => { setSourceId(e.target.value); setReview(null); }}>{pushSources.map(s => <option key={s.id} value={s.id}>{s.name} · {s.status}</option>)}</select></label>
      {status.data?.stagingSchemaReady === false && <p className="text-sm text-warning">Isolated staging tables are not deployed here. Local review works; saving configuration is gated.</p>}
      {activation && <p className="text-sm">Mapping review: <b>{activation.active ? "Active" : "Inactive"}</b>{activation.reviewed_at ? ` · ${new Date(activation.reviewed_at).toLocaleString()}` : ""}</p>}
      <Button variant="outline" disabled={status.isFetching} onClick={() => void status.refetch()}>{status.isFetching ? "Checking…" : "Re-check setup & receipt status"}</Button>
    </>}

    {selected && <div className="space-y-4 border-t pt-4">
      <h3 className="font-semibold">Owner mapping review · local authorized CSV</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">CSV file<Input type="file" accept=".csv,text/csv" onChange={e => void choose(e.target.files?.[0] ?? null)} /></label>
        <label className="text-sm">Provider DealerID<Input value={dealerId} onChange={e => setDealerId(e.target.value)} /></label>
        <label className="text-sm">Server last modified<Input type="datetime-local" value={modified} onChange={e => setModified(e.target.value)} /></label>
        <label className="text-sm">Photo column (provenance only)<select className="mt-1 block h-9 w-full rounded-md border bg-background p-2" value={photoColumn} onChange={e => setPhotoColumn(e.target.value)}><option value="">None</option>{headers.map(h => <option key={h} value={h}>{h}</option>)}</select></label>
        <label className="text-sm">Minimum valid rows<Input type="number" min={1} max={5000} value={minRows} onChange={e => setMinRows(e.target.value)} /></label>
        <label className="text-sm">Maximum missing %<Input type="number" min={0} max={25} step="0.1" value={maxMissing} onChange={e => setMaxMissing(e.target.value)} /></label>
      </div>
      {headers.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{fields.map(f => <label key={f.key} className="text-xs">{f.label}<select className="mt-1 block h-9 w-full rounded-md border bg-background p-2" value={mapping[f.key] ?? ""} onChange={e => { const next = { ...mapping }; if (e.target.value) next[f.key] = e.target.value; else delete next[f.key]; setMapping(next); setReview(null); }}><option value="">Not mapped</option>{headers.map(h => <option key={h} value={h}>{h}</option>)}</select></label>)}</div>}
      <div className="space-y-2 text-sm">
        <label className="flex items-start gap-2"><Checkbox checked={fullConfirmed} onCheckedChange={v => { setFullConfirmed(v === true); setReview(null); }} />This is the complete active inventory, not a partial or changing export.</label>
        <label className="flex items-start gap-2"><Checkbox checked={consent} onCheckedChange={v => { setConsent(v === true); setReview(null); }} />I authorize this DealerSync-to-DealerIQ rooftop delivery and mapping review.</label>
        <label className="flex items-start gap-2"><Checkbox checked={photosAuthorized} onCheckedChange={v => setPhotosAuthorized(v === true)} />Photo URLs are authorized for provenance. They are never fetched or published by this pipeline.</label>
      </div>
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={runReview}>Validate local CSV</Button><Button disabled={busy || !review?.snapshotValidated} onClick={save}>Save owner mapping · keep inactive</Button></div>
      {review && <div className="text-sm" role="status"><p><b>{review.snapshotValidated ? "Clean review · not activation" : "Held"}</b> · {review.validRows}/{review.totalRows} valid · {review.duplicates} duplicates · {review.headers.length} columns</p><p>{review.diff.adds} new · {review.diff.priceChanges} price changes · {review.diff.same} unchanged · {review.diff.notInFeed} absent · {review.diff.conflicts} conflicts · {review.photoUrls} photo URLs counted</p>{review.blockers.length > 0 && <ul className="list-disc pl-5 text-destructive">{review.blockers.map(b => <li key={b}>{b}</li>)}</ul>}</div>}
      <p className="text-xs text-muted-foreground">CSV rows never leave this browser during review. Saving sends only source settings, header names, mapping, thresholds and confirmations; it does not activate delivery.</p>
    </div>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {status.data?.receipts?.length ? <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th className="p-2">Received</th><th>Status</th><th>Bytes</th><th>Attempts</th><th>Result</th></tr></thead><tbody>{status.data.receipts.map(r => <tr key={r.id} className="border-t"><td className="p-2">{new Date(r.received_at).toLocaleString()}</td><td>{r.status}</td><td>{r.bytes}</td><td>{r.attempts}</td><td>{r.last_error ?? r.import_id ?? "—"}</td></tr>)}</tbody></table></div> : null}
  </section>;
}
