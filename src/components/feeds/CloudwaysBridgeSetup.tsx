import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { IMPORT_FIELDS } from "@/lib/inventory/csv";
import { autoMapFeed, mappingToNames, parseFeed } from "@/lib/feeds/parse";
import { reviewInventorySnapshot, resolvePhotoColumn, SNAPSHOT_MAX_BYTES } from "@/lib/feeds/snapshot";
import { getStagedFeedStatus, saveStagedFeedReview } from "@/lib/feeds/staged-feed.functions";

type Provider = "DealerSync" | "vAuto";
type SourceOption = { id: string; name: string; transport: string; status: string; provider: string; format: string };
type Review = ReturnType<typeof reviewInventorySnapshot>;
const fields = IMPORT_FIELDS.filter(f => !["external_vehicle_id", "external_dealer_id", "original_vehicle_url"].includes(f.key));

/** Owner-only provider review. Rows stay local; each source has its own identity, credential and schedule. */
export function CloudwaysBridgeSetup({ dealershipId, sources, onChanged, provider = "DealerSync" }: { dealershipId: string; sources: SourceOption[]; onChanged: () => void; provider?: Provider }) {
  const pushSources = sources.filter(s => s.transport === "webhook_push" && (s.format === "csv" || s.format === "xml") && (provider === "vAuto" ? s.provider === "vauto" : s.provider === "custom" && /dealersync|cloudways/i.test(s.name)));
  const [sourceId, setSourceId] = useState("");
  const selected = sourceId || pushSources[0]?.id || "";
  const selectedSource = pushSources.find(s => s.id === selected);
  const [formatChoice, setFormatChoice] = useState<"csv" | "xml">("csv");
  const format = selectedSource ? (selectedSource.format === "xml" ? "xml" : "csv") : formatChoice;
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [photoColumn, setPhotoColumn] = useState("");
  const [dealerId, setDealerId] = useState(provider === "DealerSync" ? "HiLineMotors" : "");
  const [fileName, setFileName] = useState(provider === "DealerSync" ? "dealersync-dealeriq.csv" : "");
  const [modified, setModified] = useState("");
  const [schedule, setSchedule] = useState("1440");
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
  const resetReview = () => { setReview(null); setMessage(""); };
  const chooseSource = (id: string) => {
    setSourceId(id); setFile(null); setHeaders([]); setMapping({}); setPhotoColumn(""); resetReview();
  };

  async function createDraft() {
    if (!/\.(csv|xml)$/i.test(fileName) || !fileName.toLowerCase().endsWith(`.${format}`)) return setMessage(`Enter the provider-authorized exact ${format.toUpperCase()} filename.`);
    setBusy(true); setMessage("");
    const { data, error } = await supabase.from("feed_sources").insert({
      dealership_id: dealershipId, name: provider === "DealerSync" ? "DealerSync Cloudways bridge" : "vAuto authorized rooftop export",
      provider: provider === "vAuto" ? "vauto" : "custom", transport: "webhook_push", format,
      auth_type: "none", schedule_minutes: Number(schedule), import_mode: "snapshot", mapping: {},
    } as never).select("id").single();
    setBusy(false);
    if (error) return setMessage(`Draft was not created: ${error.message}`);
    setSourceId(data.id); onChanged(); setMessage("Inactive source created with its own identity and schedule preference. No credential, delivery or import is enabled.");
  }

  async function choose(next: File | null) {
    setFile(next); resetReview();
    if (!next) return;
    if (next.size > SNAPSHOT_MAX_BYTES) return setMessage("Feed file exceeds 15 MB.");
    try {
      const parsed = parseFeed(await next.text(), format);
      setHeaders(parsed.headers);
      setMapping(mappingToNames(autoMapFeed(parsed.headers), parsed.headers));
      setPhotoColumn(resolvePhotoColumn(parsed.headers, provider) || parsed.headers.find(h => /photo|image|picture|img/i.test(h)) || "");
    } catch (e) { setHeaders([]); setMapping({}); setMessage(e instanceof Error ? e.message : "Feed file could not be parsed"); }
  }

  async function runReview() {
    if (!file || !headers.length) return setMessage(`Choose an authorized ${provider} ${format.toUpperCase()} file first.`);
    if (!modified) return setMessage("Enter the source file's last-modified time.");
    if (!fullConfirmed || !consent) return setMessage("Confirm full-active scope and rooftop authorization before review.");
    setBusy(true); setMessage(""); setReview(null);
    try {
      const { data, error } = await supabase.from("vehicles").select("vin, stock_number, price, status").eq("dealership_id", dealershipId).limit(5000);
      if (error) throw new Error("Saved inventory could not be read for comparison");
      const result = reviewInventorySnapshot(await file.text(), {
        dealershipId, provider, fileName: fileName.trim(), format, providerDealerId: dealerId.trim(),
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
        sourceId: selected, dealershipId, provider, providerDealerId: dealerId.trim(),
        fileName: fileName.trim(), format, headers, mapping, imageColumn: resolvePhotoColumn(headers, provider, photoColumn),
        minRows: Number(minRows), maxMissingPercent: Number(maxMissing), fullSnapshotConfirmed: true,
        consent: true, photosAuthorized,
      } });
      setMessage("Owner mapping review saved as INACTIVE for this source only. No delivery or import is enabled.");
      await qc.invalidateQueries({ queryKey: ["staged-feed-status", selected] }); onChanged();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Mapping review was not saved"); }
    finally { setBusy(false); }
  }

  const activation = status.data?.activation as { active?: boolean; reviewed_at?: string } | null;
  const title = provider === "DealerSync" ? "DealerSync · Cloudways read-only bridge" : "vAuto · authorized rooftop feed";
  return <section className="mb-8 min-w-0 space-y-4 border-y py-6" aria-label={title}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{title}</h2><span className="text-sm text-warning">Dry-run ready · Activation locked</span></div>
    <p className="text-sm text-muted-foreground">{provider === "DealerSync"
      ? "A separate PHP CLI job reads only the completed CSV and signs its exact bytes. It does not modify DealerSync, DealerIQ 1, the source CSV, QXO/SRS/ABC, or use Google Drive."
      : "CSV/XML mapping and dry-run use the same normalized staged pipeline as DealerSync. No vAuto API permission, schema, provider ID, filename or endpoint is assumed. The stale Cloudways vauto_vehicle_import file is not a feed source. Volkswagen of Richardson and Clay Cooley require separate authorized samples, sources, credentials and schedules."}</p>
    {provider === "vAuto" && <Button asChild variant="outline" size="sm"><Link to="/d/$dealershipId/onboarding" params={{ dealershipId }}>Prepare per-rooftop vAuto partner request</Link></Button>}

    <div className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm">Format<select aria-label={`${provider} staged format`} disabled={Boolean(selectedSource)} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={format} onChange={e => { setFormatChoice(e.target.value as "csv" | "xml"); setFileName(""); setFile(null); setHeaders([]); resetReview(); }}><option value="csv">CSV</option><option value="xml">XML</option></select></label>
      <label className="text-sm">Exact authorized filename<Input value={fileName} readOnly={provider === "DealerSync"} placeholder={provider === "vAuto" ? "Supplied by authorized provider" : undefined} onChange={e => { setFileName(e.target.value); resetReview(); }} /></label>
      <label className="text-sm">Independent schedule preference<select aria-label={`${provider} schedule`} disabled={Boolean(selectedSource)} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={schedule} onChange={e => setSchedule(e.target.value)}><option value="360">Every 6 hours</option><option value="720">Every 12 hours</option><option value="1440">Daily</option></select></label>
    </div>
    <p className="text-xs text-muted-foreground">Schedule preferences are configuration only. Push deliveries require a separately approved per-source bridge schedule; nothing is scheduled here.</p>

    {!pushSources.length ? <Button disabled={busy} onClick={createDraft}>Create inactive {provider} source</Button> : <>
      <label className="block max-w-xl text-sm">Source<select aria-label={`${provider} source`} className="mt-1 block h-10 w-full rounded-md border bg-background p-2" value={selected} onChange={e => chooseSource(e.target.value)}>{pushSources.map(s => <option key={s.id} value={s.id}>{s.name} · {s.status} · {s.format.toUpperCase()}</option>)}</select></label>
      {status.data?.stagingSchemaReady === false && <p className="text-sm text-warning">Isolated staging tables are not deployed here. Local review works; saving configuration is gated.</p>}
      {activation && <p className="text-sm">Mapping review: <b>{activation.active ? "Active" : "Inactive"}</b>{activation.reviewed_at ? ` · ${new Date(activation.reviewed_at).toLocaleString()}` : ""}</p>}
      <Button variant="outline" disabled={status.isFetching} onClick={() => void status.refetch()}>{status.isFetching ? "Checking…" : "Re-check setup & receipt status"}</Button>
    </>}

    {selected && <div className="space-y-4 border-t pt-4">
      <h3 className="font-semibold">Owner mapping review · local authorized {format.toUpperCase()}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">{format.toUpperCase()} file<Input aria-label={`${provider} mapping file`} type="file" accept={format === "csv" ? ".csv,text/csv" : ".xml,application/xml,text/xml"} onChange={e => void choose(e.target.files?.[0] ?? null)} /></label>
        <label className="text-sm">Exact provider DealerID<Input value={dealerId} placeholder={provider === "vAuto" ? "Required from authorized sample" : undefined} onChange={e => { setDealerId(e.target.value); resetReview(); }} /></label>
        <label className="text-sm">Source last modified<Input type="datetime-local" value={modified} onChange={e => setModified(e.target.value)} /></label>
        <label className="text-sm">Photo column (provenance only)<select className="mt-1 block h-9 w-full rounded-md border bg-background p-2" value={photoColumn} onChange={e => { setPhotoColumn(e.target.value); resetReview(); }}><option value="">Auto-detect exact DealerSync header</option>{headers.map(h => <option key={h} value={h}>{h}</option>)}</select></label>
        <label className="text-sm">Minimum valid rows<Input type="number" min={1} max={5000} value={minRows} onChange={e => setMinRows(e.target.value)} /></label>
        <label className="text-sm">Maximum missing %<Input type="number" min={0} max={25} step="0.1" value={maxMissing} onChange={e => setMaxMissing(e.target.value)} /></label>
      </div>
      {headers.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{fields.map(f => <label key={f.key} className="text-xs">{f.label}<select className="mt-1 block h-9 w-full rounded-md border bg-background p-2" value={mapping[f.key] ?? ""} onChange={e => { const next = { ...mapping }; if (e.target.value) next[f.key] = e.target.value; else delete next[f.key]; setMapping(next); setReview(null); }}><option value="">Not mapped</option>{headers.map(h => <option key={h} value={h}>{h}</option>)}</select></label>)}</div>}
      <div className="space-y-2 text-sm">
        <label className="flex items-start gap-2"><Checkbox checked={fullConfirmed} onCheckedChange={v => { setFullConfirmed(v === true); resetReview(); }} />This is the complete active inventory for this rooftop, not a partial or changing export.</label>
        <label className="flex items-start gap-2"><Checkbox checked={consent} onCheckedChange={v => { setConsent(v === true); resetReview(); }} />I authorize this {provider}-to-DealerIQ rooftop delivery and mapping review.</label>
        <label className="flex items-start gap-2"><Checkbox checked={photosAuthorized} onCheckedChange={v => { setPhotosAuthorized(v === true); resetReview(); }} />Photo URLs are authorized for provenance. They are never fetched or published by this pipeline.</label>
      </div>
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={runReview}>Validate local {format.toUpperCase()} · no import</Button><Button disabled={busy || !review?.snapshotValidated} onClick={save}>Save owner mapping · keep inactive</Button></div>
      {review && <div className="text-sm" role="status"><p><b>{review.snapshotValidated ? "Clean dry-run · not activation" : "Held"}</b> · {review.validRows}/{review.totalRows} valid · {review.duplicates} duplicates · {review.headers.length} columns</p><p>{review.diff.adds} new · {review.diff.priceChanges} price changes · {review.diff.same} unchanged · {review.diff.notInFeed} absent · {review.diff.conflicts} conflicts · {review.photoUrls} photo URLs counted</p>{review.blockers.length > 0 && <ul className="list-disc pl-5 text-destructive">{review.blockers.map(b => <li key={b}>{b}</li>)}</ul>}</div>}
      <p className="text-xs text-muted-foreground">Rows never leave this browser during review. Saving sends only source settings, header names, mapping, thresholds and confirmations; it does not activate delivery.</p>
    </div>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {status.data?.receipts?.length ? <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th className="p-2">Received</th><th>Status</th><th>Bytes</th><th>Attempts</th><th>Result</th></tr></thead><tbody>{status.data.receipts.map(r => <tr key={r.id} className="border-t"><td className="p-2">{new Date(r.received_at).toLocaleString()}</td><td>{r.status}</td><td>{r.bytes}</td><td>{r.attempts}</td><td>{r.last_error ?? r.import_id ?? "—"}</td></tr>)}</tbody></table></div> : null}
  </section>;
}
