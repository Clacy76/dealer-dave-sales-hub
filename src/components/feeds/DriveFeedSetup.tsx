import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, Save, FileSearch } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { driveSetupSchema, type DriveSetup } from "@/lib/feeds/drive";
import { driveStatus, saveDriveSetup, reviewDriveFeed } from "@/lib/feeds/drive.functions";

export function DriveFeedSetup({ dealershipId, owner }: { dealershipId: string; owner: boolean }) {
  const statusFn = useServerFn(driveStatus); const saveFn = useServerFn(saveDriveSetup); const reviewFn = useServerFn(reviewDriveFeed); const qc = useQueryClient();
  const status = useQuery({ queryKey: ["drive-review", dealershipId], queryFn: () => statusFn({ data: { dealershipId } }) });
  const [form, setForm] = useState({ provider: "DealerSync", folderId: "", fileName: "dealersync-dealeriq.csv", providerDealerId: dealershipId === "18e41ad9-fe06-407b-9533-d02c7c1830b9" ? "HiLineMotors" : "", minRows: 1, maxMissingPercent: 20, imageColumn: "", consent: false, fullSnapshotConfirmed: false, photosAuthorized: false });
  const [mapping, setMapping] = useState<Record<string, string>>({}); const [sample, setSample] = useState<string>(); const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof reviewDriveFeed>> | null>(null);
  const [error, setError] = useState("");
  async function act(kind: "save" | "sample" | "drive") {
    const parsed = driveSetupSchema.safeParse({ ...form, dealershipId, mapping });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Complete the setup"); return; }
    setBusy(true); setError("");
    try {
      if (kind === "save") { await saveFn({ data: parsed.data }); toast.success("Setup saved. Automatic sync is not activated."); }
      else { const out = await reviewFn({ data: { setup: parsed.data, ...(kind === "sample" ? { sample } : {}) } }); setResult(out); setMapping(out.mapping as Record<string, string>); }
    } catch (e) { setError(e instanceof Error ? e.message : "Review failed"); }
    finally { setBusy(false); void qc.invalidateQueries({ queryKey: ["drive-review", dealershipId] }); }
  }
  const textField = (key: "folderId" | "fileName" | "providerDealerId", label: string) => <label className="min-w-0 space-y-2 text-sm">{label}<Input value={form[key]} onChange={e => { setForm(f => ({ ...f, [key]: e.target.value })); setResult(null); }} /></label>;
  return <section className="mb-8 min-w-0 space-y-5 border-y py-6" aria-label="Google Drive inventory">
    <div className="flex flex-wrap justify-between gap-3"><h2 className="text-xl font-semibold">Google Drive · Daily inventory</h2><span className="text-sm text-warning">Shadow review only · Automatic sync blocked</span></div>
    <dl className="grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-muted-foreground">Drive account</dt><dd>{status.isError ? "Status unavailable" : status.isPending ? "Checking…" : status.data.connected ? "Connected · folder access not yet verified" : "Not connected"}</dd></div><div><dt className="text-muted-foreground">Daily synchronization</dt><dd>Not scheduled</dd></div><div><dt className="text-muted-foreground">Missing vehicles</dt><dd>Review only · no archive or deletion</dd></div></dl>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className="space-y-2 text-sm">Provider<select aria-label="Drive inventory provider" className="h-10 w-full rounded-md border bg-background px-3" value={form.provider} onChange={e => setForm(f => ({ ...f, provider: e.target.value }))}>{["DealerSync", "vAuto", "CDK", "Reynolds", "Other"].map(p => <option key={p}>{p}</option>)}</select></label>
      {textField("providerDealerId", "Exact provider DealerID")}{textField("folderId", "Authorized Google Drive folder ID")}{textField("fileName", "Exact CSV filename")}
      <label className="space-y-2 text-sm">Minimum full snapshot rows<Input type="number" min={1} max={5000} value={form.minRows} onChange={e => setForm(f => ({ ...f, minRows: Number(e.target.value) }))} /></label>
      <label className="space-y-2 text-sm">Maximum missing percentage<Input type="number" min={0} max={25} value={form.maxMissingPercent} onChange={e => setForm(f => ({ ...f, maxMissingPercent: Number(e.target.value) }))} /></label>
    </div>
    <fieldset className="space-y-3">{([ ["consent", "I am authorized to review this rooftop’s inventory through this Drive folder."], ["fullSnapshotConfirmed", "Provider confirms a full active-inventory snapshot; legacy delivery stays unchanged."], ["photosAuthorized", "Dealer authorizes inventory photo URL review (not photo publication)."] ] as const).map(([key, label]) => <label key={key} className="flex items-start gap-3 text-sm"><input type="checkbox" checked={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.checked }))} /><span>{label}</span></label>)}</fieldset>
    <label className="block space-y-2 text-sm">Authorized sample CSV<input aria-label="Drive sample CSV" type="file" accept=".csv,text/csv" className="block max-w-full" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 2_000_000) { setError("Sample review is limited to 2 MB."); return; } setSample(await file.text()); setResult(null); }} /></label>
    <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={!owner || busy} onClick={() => void act("save")}><Save />Save setup</Button><Button variant="outline" disabled={!sample || busy} onClick={() => void act("sample")}><FileSearch />Review sample</Button><Button disabled={!status.data?.connected || busy} onClick={() => void act("drive")}><RefreshCw />{busy ? "Reviewing…" : "Check Drive now"}</Button></div>
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    {result && <div className="space-y-4 border-y py-4"><p role="status" className="text-sm">{result.fromSample ? "Uploaded sample only · Drive receipt not verified" : "Drive file received for review"} · {result.totalRows} rows · {result.validRows} valid · {result.duplicates} duplicates · {result.snapshotValidated ? "Validation passed; activation still blocked" : "Snapshot held"}. No inventory changed.</p><p className="text-sm">{result.diff.adds} potential additions · {result.diff.priceChanges} price changes · {result.diff.notInFeed} missing · {result.photoUrls} photo URLs detected · {result.rejectedPhotoUrls} rejected. Photos are not fetched or approved.</p><ul className="list-disc space-y-1 pl-5 text-sm text-destructive">{result.blockers.map(b => <li key={b}>{b}</li>)}</ul>
      <div className="grid gap-3 sm:grid-cols-3">{Object.entries(mapping).map(([field, value]) => <label key={field} className="min-w-0 space-y-1 text-xs">{field}<select aria-label={`Drive map ${field}`} className="h-9 w-full rounded-md border bg-background px-2" value={value} onChange={e => setMapping(m => ({ ...m, [field]: e.target.value }))}>{result.headers.map(h => <option key={h}>{h}</option>)}</select></label>)}<label className="space-y-1 text-xs">Photo URL column<select aria-label="Drive photo URL column" className="h-9 w-full rounded-md border bg-background px-2" value={form.imageColumn} onChange={e => setForm(f => ({ ...f, imageColumn: e.target.value }))}><option value="">Not mapped</option>{result.headers.map(h => <option key={h}>{h}</option>)}</select></label></div></div>}
    <details><summary className="cursor-pointer text-sm font-medium">My saved setup and review history</summary><ul className="mt-3 divide-y text-sm">{status.data?.events.map(e => <li className="py-3" key={e.id}>{new Date(e.created_at).toLocaleString()} · {e.action.replace("drive.", "").replaceAll("_", " ")}<details><summary className="cursor-pointer text-xs">Evidence</summary><pre className="mt-2 whitespace-pre-wrap break-all text-xs">{JSON.stringify(e.details, null, 2)}</pre></details>{e.action === "drive.setup_prepared" && <Button variant="ghost" onClick={() => { const d = e.details as { setup?: unknown }; const parsed = driveSetupSchema.safeParse(d.setup); if (parsed.success) { const s: DriveSetup = parsed.data; setForm(s); setMapping(s.mapping); setResult(null); } }}>Load setup</Button>}</li>)}</ul></details>
  </section>;
}