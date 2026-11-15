import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectPhotoPhase, type PhotoJobInput } from "@/lib/inventory/photo-ingestion";
import { preparePhotoTransfer } from "@/lib/inventory/photo-transfer";

type Manifest = Awaited<ReturnType<typeof preparePhotoTransfer>>;
export function PhotoImportPreparation({ manifest }: { manifest: Manifest | null }) {
  const [phase, setPhase] = useState<PhotoJobInput["phase"]>("canary");
  const [rightsReference, setRightsReference] = useState("DealerSync Alex Garcia — November 13, 2026");
  const [result, setResult] = useState<ReturnType<typeof selectPhotoPhase> | null>(null);
  const [error, setError] = useState("");
  const dryRun = () => {
    setError("");
    if (!manifest) return;
    try { setResult(selectPhotoPhase(manifest.items, phase)); }
    catch { setError("Duplicate cover or source identity; review the local manifest."); }
  };
  return <div className="space-y-3 border-t pt-3" aria-label="Private photo import preparation">
    <h3 className="font-semibold">Private photo importer · Source rights confirmed</h3>
    <p className="text-sm text-warning">Current feed access, isolated retrieval/storage test and tested activation remain required. No provider rate restriction; no job is active.</p>
    <label className="block text-sm">Written permission reference (local draft only)
      <Input aria-label="Photo permission reference" value={rightsReference} onChange={e => setRightsReference(e.target.value)} />
    </label>
    <div role="group" aria-label="Photo import phase" className="flex flex-wrap gap-2">
      {([["canary", "3-cover test"], ["covers", "Current feed covers"], ["galleries", "Current feed galleries"]] as const).map(([value, label]) => <Button key={value} variant={phase === value ? "secondary" : "outline"} aria-pressed={phase === value} onClick={() => { setPhase(value); setResult(null); }}>{label}</Button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={dryRun} disabled={!manifest}>Dry-run selected phase locally</Button>
      <Button disabled>Approve and start — blocked</Button>
    </div>
    {result && <p role="status" className="text-sm">{result.selected} selected / {result.expected} required · {result.ready ? "Local count ready" : "Count mismatch"} · {result.concurrency} at a time · up to {result.maxAttempts} attempts · 0 uploads</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}