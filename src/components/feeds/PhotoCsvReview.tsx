import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { photoCsvHeaders, reviewPhotoCsv } from "@/lib/inventory/photo-csv";
import { useServerFn } from "@tanstack/react-start";
import { getOwnerPhotoTransferStatus } from "@/lib/inventory/photo-transfer.functions";
import { preparePhotoTransfer } from "@/lib/inventory/photo-transfer";
import { PhotoImportPreparation } from "./PhotoImportPreparation";
import { PhotoBridgeCanaryPanel } from "./PhotoBridgeCanaryPanel";
import { HILINE_PHOTO_DEALERSHIP } from "@/lib/inventory/photo-csv";

export function PhotoCsvReview({ dealershipId }: { dealershipId: string }) {
  const [text, setText] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [separator, setSeparator] = useState("auto");
  const [rights, setRights] = useState(true);
  const [review, setReview] = useState<ReturnType<typeof reviewPhotoCsv> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [manifest, setManifest] = useState<Awaited<ReturnType<typeof preparePhotoTransfer>> | null>(null);
  const statusFn = useServerFn(getOwnerPhotoTransferStatus);
  const [transferStatus, setTransferStatus] = useState<Awaited<ReturnType<typeof statusFn>> | null>(null);
  function download(name: string, contents: string, type: string) {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement("a"); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
  }
  async function prepare() {
    setBusy(true); setError("");
    try {
      const status = await statusFn({ data: { dealershipId } }); setTransferStatus(status);
      const { data, error: failure } = await supabase.from("vehicles").select("id,dealership_id,vin,stock_number").eq("dealership_id", dealershipId).order("id").limit(5000);
      if (failure) throw new Error("Vehicle identities could not be rechecked.");
      const manifest = await preparePhotoTransfer(text, columns, data ?? [], dealershipId);
      setManifest(manifest);
      download("hiline-private-photo-manifest.json", JSON.stringify(manifest, null, 2), "application/json");
    } catch (e) { setError(e instanceof Error ? e.message : "Preparation failed."); }
    finally { setBusy(false); }
  }
  async function choose(file?: File) {
    setReview(null); setError(""); setColumns([]); setHeaders([]); setText(""); setRights(true);
    setManifest(null);
    if (!file) return;
    try {
      if (file.name !== "dealersync-dealeriq.csv") throw new Error("Choose the same dealersync-dealeriq.csv file.");
      if (file.size > 10 * 1024 * 1024) throw new Error("CSV exceeds 10 MB.");
      const contents = await file.text();
      setHeaders(photoCsvHeaders(contents)); setText(contents);
    } catch (e) { setError(e instanceof Error ? e.message : "CSV could not be read."); }
  }
  async function check() {
    setBusy(true); setError(""); setReview(null);
    try {
      const existing: { id: string; dealership_id: string; vin: string | null; stock_number: string | null }[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error: failure } = await supabase.from("vehicles").select("id,dealership_id,vin,stock_number").eq("dealership_id", dealershipId).order("id").range(offset, offset + 999);
        if (failure) throw new Error("Saved vehicle identities could not be read.");
        existing.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      setReview(reviewPhotoCsv(text, columns, separator, existing, dealershipId, rights));
    } catch (e) { setError(e instanceof Error ? e.message : "Photo review failed."); }
    finally { setBusy(false); }
  }
  return <section aria-label="DealerSync photo review" className="photo-review-surface mb-8 space-y-4 border-y py-6">
    <h2 className="text-xl font-semibold">DealerSync photos · Local review</h2>
    <p>DealerSync photo download, storage and display permission confirmed November 13 by Alex Garcia, as reported by Curtis Lacy. No provider rate restrictions. Photos have not been imported.</p>
    <p>The vehicle replacement imports no photos. Re-select the same CSV to check its actual photo columns. The CSV stays in your browser; no images are requested and no saved records change.</p>
    {dealershipId === HILINE_PHOTO_DEALERSHIP && <PhotoBridgeCanaryPanel />}
    <Input aria-label="Photo review CSV" type="file" accept=".csv,text/csv" onChange={e => void choose(e.target.files?.[0])} />
    {!!headers.length && <>
      <fieldset className="grid gap-2 sm:grid-cols-3"><legend className="mb-2 text-sm">Actual photo URL columns</legend>{headers.map((h, i) => <label key={i} className="flex items-start gap-2 text-sm"><Checkbox checked={columns.includes(h)} onCheckedChange={v => { setColumns(c => v === true ? [...c, h] : c.filter(x => x !== h)); setReview(null); }} />{h}</label>)}</fieldset>
      <label className="block text-sm">URL separator<select aria-label="Photo URL separator" className="ml-2 rounded-md border bg-background p-2" value={separator} onChange={e => { setSeparator(e.target.value); setReview(null); }}><option value="auto">Auto-detect</option><option value="single">One URL per cell</option><option value="|">Pipe |</option><option value=";">Semicolon ;</option><option value=",">Comma ,</option><option value="newline">Newlines</option><option value="json">JSON array</option></select></label>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={rights} onCheckedChange={v => { setRights(v === true); setReview(null); }} />Apply confirmed DealerSync rights to images.dealersync.com only.</label>
      <Button onClick={() => void check()} disabled={busy || !columns.length}>{busy ? "Checking…" : "Review photo mapping"}</Button>
    </>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {review && <div role="status" className="space-y-2 text-sm">
      <p>{review.totalRows} rows · {review.matched} matched · {review.unmatched} unmatched · {review.conflicts} conflicts</p>
      <p>{review.rowsWithUrls} matched vehicles with URLs · {review.urls} HTTPS URL candidates · {review.rejected} rejected · {review.approved} host-and-rights-approved · 0 photos imported</p>
      <p>Source hosts (not requested): {review.hosts.join(", ") || "None"}</p>
      <p>Detected URL tokens: HTTP {review.schemes.http} · HTTPS {review.schemes.https} · protocol-relative {review.schemes.protocolRelative} · other {review.schemes.other}</p>
      <p>Cell syntax: {Object.entries(review.formats).map(([name, count]) => `${name}: ${count}`).join(" · ") || "Empty"}</p>
      <p>Safe structure only: {review.structures.join(" · ") || "Empty"}</p>
      <p>Rejection reasons: {Object.entries(review.reasons).map(([name, count]) => `${name}: ${count}`).join(" · ") || "None"}</p>
      <p>HTTPS token rejections: {Object.entries(review.httpsReasons).map(([name, count]) => `${name}: ${count}`).join(" · ") || "None"}</p>
      <p>{review.recommendation}</p>
      <p className="text-warning">Source rights confirmed. Import remains blocked pending current feed access, isolated retrieval/storage validation and tested activation.</p>
      {review.urls > 0 && review.hosts.length === 1 && review.hosts[0] === "images.dealersync.com" && <div className="space-y-2 border-t pt-3">
        <h3 className="font-semibold">HiLine private photo transfer · Source rights confirmed</h3>
        <p>Recognized source: images.dealersync.com. URLs remain valid until dealer deletion or vehicle sale/removal. No download job is active.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || !rights || review.conflicts > 0 || review.unmatched > 0 || review.rejected > 0} onClick={() => void prepare()}>Prepare private manifest locally</Button>
          <Button disabled>Import photos — blocked</Button>
        </div>
        <p>The downloaded manifest contains private source URLs. Keep it private; do not paste it into chat. Preparing it does not fetch photos or change saved records.</p>
        {transferStatus && <p>Owner {transferStatus.owner} · {transferStatus.photoRows} saved photos · Source rights confirmed · {transferStatus.state}: current feed access, isolated retrieval/storage and durable import receipts pending.</p>}
      </div>}
    </div>}
    <PhotoImportPreparation key={`${columns.join("|")}/${separator}/${rights}`} manifest={manifest} />
    <p>For photos available on your computer now: open the matched vehicle → Upload photos. Existing photos remain unchanged.</p>
  </section>;
}