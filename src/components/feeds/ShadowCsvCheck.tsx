import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reviewInventorySnapshot, SNAPSHOT_MAX_BYTES } from "@/lib/feeds/snapshot";

type Review = ReturnType<typeof reviewInventorySnapshot>;

/** Owner-only, browser-local review. Reads saved inventory under RLS; never writes, uploads or stores the CSV. */
export function ShadowCsvCheck({ dealershipId }: { dealershipId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [dealerId, setDealerId] = useState("HiLineMotors");
  const [modified, setModified] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [photoColumn, setPhotoColumn] = useState("");

  async function run() {
    setError(""); setReview(null);
    if (!file) return setError("Choose the CSV you downloaded.");
    if (file.size > SNAPSHOT_MAX_BYTES) return setError("CSV exceeds 15 MB.");
    if (!modified) return setError("Enter the server's last-modified time shown in your SFTP client.");
    setBusy(true);
    try {
      const { data, error: e } = await supabase.from("vehicles").select("vin, stock_number, price, status").eq("dealership_id", dealershipId).limit(5000);
      if (e) throw new Error("Saved inventory could not be read for comparison.");
      const text = await file.text();
      const headers = (text.split(/\r?\n/, 1)[0] ?? "").split(",").map(h => h.replace(/^"|"$/g, "").trim());
      const column = photoColumn && headers.includes(photoColumn) ? photoColumn : headers.find(h => /photo|image|picture|img/i.test(h)) ?? "";
      setPhotoColumn(column);
      setReview(reviewInventorySnapshot(text, { dealershipId, provider: "DealerSync", fileName: "dealersync-dealeriq.csv", format: "csv", providerDealerId: dealerId.trim(), mapping: {}, imageColumn: column, minRows: 1, maxMissingPercent: 20, fullSnapshotConfirmed: true, consent: true, photosAuthorized: false }, data ?? [], new Date(modified).toISOString()));
    } catch (e) { setError(e instanceof Error ? e.message : "Review failed."); }
    finally { setBusy(false); }
  }

  return <section className="mb-8 min-w-0 space-y-4 border-y py-6" aria-label="Shadow CSV check">
    <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl font-semibold">Shadow CSV check</h2><span className="text-sm text-warning">Review only · Nothing is saved</span></div>
    <p className="text-sm text-muted-foreground">Check a DealerSync CSV you downloaded yourself. It is read in this browser only and compared with saved inventory. No vehicles, photos or QR codes change, and nothing is sent to the server or Cloudways.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm">CSV file<Input type="file" accept=".csv,text/csv" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      <label className="text-sm">Provider DealerID<Input value={dealerId} onChange={e => setDealerId(e.target.value)} /></label>
      <label className="text-sm">Server last modified<Input type="datetime-local" value={modified} onChange={e => setModified(e.target.value)} /></label>
    </div>
    <Button onClick={run} disabled={busy}>{busy ? "Checking…" : "Run shadow check"}</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {review && <div className="space-y-3 text-sm" role="status">
      <p><b>{review.snapshotValidated ? "Passed validation (not import approval)" : "Held"}</b> · {review.totalRows} rows · {review.validRows} valid · {review.duplicates} duplicates · {review.headers.length} columns</p>
      <p>Compared with saved inventory: {review.diff.adds} new · {review.diff.priceChanges} price changes · {review.diff.statusChanges} status changes · {review.diff.same} unchanged · {review.diff.notInFeed} not in file ({review.missingPercent.toFixed(1)}%) · {review.diff.conflicts} conflicts · photo URLs {review.photoUrls}</p>
      <label className="block text-sm">Photo column (counted only, never downloaded)
        <select className="mt-1 block w-full max-w-sm rounded-md border bg-background p-2" value={photoColumn} onChange={e => setPhotoColumn(e.target.value)}>
          <option value="">None</option>{review.headers.map(h => <option key={h} value={h}>{h}</option>)}
        </select></label>
      <p className="text-xs text-muted-foreground">{photoColumn ? `Photo URLs counted from “${photoColumn}”: ${review.photoUrls} (${review.rejectedPhotoUrls} rejected).` : "No photo column selected, so photos were not checked."} Change it and run again.</p>
      <details><summary>Columns and mapping</summary><p className="break-words text-xs">Headers: {review.headers.join(", ")}</p><p className="break-words text-xs">Mapped: {Object.entries(review.mapping).filter(([, v]) => v).map(([k, v]) => `${k}←${v}`).join(", ")}</p></details>
      {review.validRows > 0 && review.duplicates === 0 && review.diff.conflicts === 0 && <div className="rounded-md border bg-card p-3">
        <Button asChild><Link to="/d/$dealershipId/inventory/import" params={{ dealershipId }} search={{ provider: "dealersync" }}>Preview owner replacement</Link></Button>
        <p className="mt-2 text-xs text-muted-foreground">Re-select this same CSV there. Nothing changes until you review the mapping, download the required vehicle backup and explicitly click Confirm Replace.</p>
      </div>}
      {review.blockers.length > 0 && <ul className="list-disc pl-5 text-destructive">{review.blockers.map(b => <li key={b}>{b}</li>)}</ul>}
      {review.errors.length > 0 && <details><summary>First row problems ({review.errors.length})</summary><ul className="list-disc pl-5 text-xs">{review.errors.map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}</ul></details>}
    </div>}
  </section>;
}
