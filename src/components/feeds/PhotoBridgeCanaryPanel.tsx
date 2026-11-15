import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DailySyncPolicy } from "./DailySyncPolicy";
import { approvePhotoCanary, controlPhotoJob, markPhotoCanaryPassed, queuePhotoPhase, getPhotoCanaryStatus, recordPhotoRights, registerPhotoBridgeKey, revokePhotoBridgeKey } from "@/lib/inventory/photo-canary.functions";

type Status = Awaited<ReturnType<typeof getPhotoCanaryStatus>>;

/** Owner panel for the Cloudways-local photo bridge. Each step reflects saved database state only. */
export function PhotoBridgeCanaryPanel() {
  const statusFn = useServerFn(getPhotoCanaryStatus);
  const registerFn = useServerFn(registerPhotoBridgeKey);
  const revokeFn = useServerFn(revokePhotoBridgeKey);
  const rightsFn = useServerFn(recordPhotoRights);
  const canaryFn = useServerFn(approvePhotoCanary);
  const jobFn = useServerFn(controlPhotoJob);
  const passFn = useServerFn(markPhotoCanaryPassed);
  const queueFn = useServerFn(queuePhotoPhase);
  const [phaseConfirm, setPhaseConfirm] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [dailyRefreshKey, setDailyRefreshKey] = useState(0);
  const [publicKey, setPublicKey] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const statusRef = useRef(statusFn);
  statusRef.current = statusFn;
  const refresh = useCallback(async () => {
    try { setStatus(await statusRef.current()); setError(""); } catch { setError("Bridge status could not be read. Owner access is required."); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true); setError("");
    try { await action(); await refresh(); } catch (e) { setError(e instanceof Error && e.message.length < 120 ? e.message : failure); }
    finally { setBusy(false); }
  }

  const canary = status?.jobs.find(j => j.phase === "canary");
  const covers = status?.jobs.filter(j => j.phase === "covers") ?? [];
  const galleries = status?.jobs.filter(j => j.phase === "galleries") ?? [];
  const sum = (js: typeof covers, k: "total" | "committed" | "failed" | "waiting") => js.reduce((n, j) => n + j.counts[k], 0);
  const unreviewed = (status?.jobs ?? []).filter(j => j.phase !== "canary" && ["complete", "partial"].includes(j.state) && !j.reviewed_at && j.counts.committed > 0);
  const retryable = (status?.jobs ?? []).filter(j => j.counts.failed > 0);
  const coversReviewed = covers.some(j => j.reviewed_at && ["complete", "partial"].includes(j.state));
  const nextPhase = !covers.length ? "covers" : coversReviewed ? "galleries" : null;
  const phaseWord = nextPhase === "covers" ? "APPROVE CURRENT FEED COVERS" : "APPROVE FULL GALLERIES";
  const committed = canary?.items.filter(i => i.state === "committed").length ?? 0;
  return <div className="space-y-4 border-t pt-4" aria-label="Cloudways photo bridge">
    <h3 className="font-semibold">Cloudways photo bridge · Three-car test</h3>
    <p>The bridge runs on HiLine's Cloudways server, reads the DealerSync CSV there and signs every request with its own key. No Cloudways password is stored here.</p>
    {!status && !error && <p role="status">Loading bridge status…</p>}
    {status && <ol className="list-decimal space-y-4 pl-5">
      <li>
        <p className="font-semibold">Bridge key {status.key ? "· Registered" : "· Not registered"}</p>
        {status.key ? <p>Key {status.key.key_id} · registered {new Date(status.key.registered_at).toLocaleString()} · {status.key.last_used_at ? `last signed request ${new Date(status.key.last_used_at).toLocaleString()}` : "no signed request yet"}</p>
          : <p>Paste the public key printed by the bridge's <code>keygen</code> command. It is not a password.</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <Input aria-label="Bridge public key" className="max-w-md" placeholder="44-character public key" value={publicKey} onChange={e => setPublicKey(e.target.value)} />
          <Button disabled={busy || !publicKey.trim()} onClick={() => void run(async () => { await registerFn({ data: { publicKey: publicKey.trim() } }); setPublicKey(""); }, "Key was not accepted.")}>{status.key ? "Replace key" : "Register key"}</Button>
          {status.key && <Button variant="outline" disabled={busy} onClick={() => void run(() => revokeFn(), "Revoke failed.")}>Revoke key</Button>}
        </div>
      </li>
      <li>
        <p className="font-semibold">DealerSync rights {status.authorization ? "· Recorded" : "· Not recorded"}</p>
        {status.authorization ? <p>{status.authorization.reference} · valid until {new Date(status.authorization.expiresAt).toLocaleDateString()}</p>
          : <Button className="mt-2" variant="outline" disabled={busy} onClick={() => void run(() => rightsFn(), "Rights record failed.")}>Record November 13 DealerSync permission</Button>}
      </li>
      <li>
        <p className="font-semibold">Cloudways CSV received {status.receipt ? "· Yes" : "· Waiting for bridge"}</p>
        {status.receipt ? <p>{status.receipt.rows} rows · {status.receipt.matched} matched by VIN and stock · {status.receipt.unmatched} not matched · {status.receipt.absent} saved cars missing from feed (not hidden or deleted) · {status.receipt.urlCount} photo links · received {new Date(status.receipt.receivedAt).toLocaleString()}</p>
          : <p>Appears after the bridge's <code>source</code> command runs on Cloudways.</p>}
      </li>
      <li>
        <p className="font-semibold">Three-car test {canary ? `· ${canary.state}` : "· Not approved"}</p>
        {!canary && <div className="mt-2 flex flex-wrap gap-2">
          <Input aria-label="Type APPROVE 3 COVER TEST" className="max-w-xs" placeholder="Type APPROVE 3 COVER TEST" value={confirm} onChange={e => setConfirm(e.target.value)} />
          <Button disabled={busy || !status.key || !status.authorization || !status.receipt || confirm !== "APPROVE 3 COVER TEST"} onClick={() => void run(() => canaryFn({ data: { confirmation: "APPROVE 3 COVER TEST" } }), "Test approval failed.")}>Approve 3-car test</Button>
        </div>}
        {canary && <>
          <p>{committed} of {canary.items.length} cover photos stored privately. Run the bridge's <code>photos</code> command on Cloudways to process them.</p>
          <ul className="mt-2 grid gap-3 sm:grid-cols-3">
            {canary.items.map(i => <li key={i.id} className="space-y-1">
              {i.thumb ? <img src={i.thumb} alt={`Stored cover for ${i.vehicle || i.vin}`} className="aspect-[4/3] w-full rounded-md border object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-md border">{i.state}</div>}
              <p>{i.vehicle} · Stock {i.stock}</p>
              <p>VIN {i.vin}{i.width ? ` · ${i.width}×${i.height}` : ""}{i.error ? ` · ${i.error}` : ""}</p>
            </li>)}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            {canary.state === "complete" && !canary.reviewed_at && <Button disabled={busy} onClick={() => void run(() => jobFn({ data: { action: "review", jobId: canary.id, confirmation: "APPROVE PRIVATE PHOTOS FOR DISPLAY" } }), "Display approval failed.")}>Approve these 3 for vehicle galleries</Button>}
            {canary.reviewed_at && <p>Approved for display {new Date(canary.reviewed_at).toLocaleString()}. </p>}
            {["queued", "running"].includes(canary.state) && <Button variant="outline" disabled={busy} onClick={() => void run(() => jobFn({ data: { action: "pause", jobId: canary.id } }), "Pause failed.")}>Pause test</Button>}
          </div>
        </>}
      </li>
      {canary?.reviewed_at && <li>
        <p className="font-semibold">All feed cars {status.authorization?.canaryPassed ? "· Unlocked" : "· Locked"}</p>
        {!status.authorization?.canaryPassed ? <>
          <p>Confirm the three test photos look right. This unlocks the next steps; nothing downloads until you approve each one.</p>
          <Button className="mt-2" disabled={busy} onClick={() => void run(() => passFn(), "Could not confirm the test.")}>The 3 test photos look right</Button>
        </> : <div className="space-y-3">
          <p>Covers: {sum(covers, "committed")} of {sum(covers, "total")} stored{sum(covers, "failed") ? ` · ${sum(covers, "failed")} failed` : ""}{covers.length ? (coversReviewed ? " · approved for display" : "") : " · not queued"}</p>
          <p>Full galleries: {sum(galleries, "committed")} of {sum(galleries, "total")} stored in {galleries.length} batches{sum(galleries, "failed") ? ` · ${sum(galleries, "failed")} failed` : ""}{galleries.length ? "" : " · not queued"}</p>
          {nextPhase && <div className="flex flex-wrap gap-2">
            <Input aria-label={`Type ${phaseWord}`} className="max-w-xs" placeholder={`Type ${phaseWord}`} value={phaseConfirm} onChange={e => setPhaseConfirm(e.target.value)} />
            <Button disabled={busy || phaseConfirm !== phaseWord} onClick={() => void run(async () => { await queueFn({ data: nextPhase === "covers" ? { phase: "covers", confirmation: "APPROVE CURRENT FEED COVERS" } : { phase: "galleries", confirmation: "APPROVE FULL GALLERIES" } }); setPhaseConfirm(""); }, "Queueing failed.")}>{nextPhase === "covers" ? "Queue cover photo for every matched car" : "Queue full galleries"}</Button>
          </div>}
          {!nextPhase && covers.length > 0 && !coversReviewed && <p>When covers finish, approve them below to unlock full galleries.</p>}
          {unreviewed.length > 0 && <Button disabled={busy} onClick={() => void run(async () => { for (const j of unreviewed) await jobFn({ data: { action: "review", jobId: j.id, confirmation: "APPROVE PRIVATE PHOTOS FOR DISPLAY" } }); }, "Display approval failed.")}>Approve {unreviewed.reduce((n, j) => n + j.counts.committed, 0)} finished photos for galleries</Button>}
          {retryable.length > 0 && <Button variant="outline" disabled={busy} onClick={() => void run(async () => { for (const j of retryable) await jobFn({ data: { action: "retry_failed", jobId: j.id } }); }, "Retry failed.")}>Retry {status.failureTotal} failed photos</Button>}
          {status.failures.length > 0 && <details><summary>Failed photos by car</summary><ul className="mt-1 space-y-1">{status.failures.map(f => <li key={f.id}>Stock {f.stock} · photo {f.ordinal + 1} · {f.error ?? "failed"} · {f.attempts} tries</li>)}</ul></details>}
          {status.receipt?.unmatchedRows && status.receipt.unmatchedRows.length > 0 && <details><summary>{status.receipt.unmatchedRows.length} feed cars not matched (no photos added)</summary><ul className="mt-1 space-y-1">{status.receipt.unmatchedRows.map(r => <li key={r.vin}>Stock {r.stock} · VIN {r.vin} · {r.reason === "saved_car_not_available" ? "saved car is hidden or sold" : "no saved car with this VIN and stock"}</li>)}</ul></details>}
          {status.receipt?.absentRows && status.receipt.absentRows.length > 0 && <details><summary>{status.receipt.absentRows.length} saved cars missing from feed (kept, not hidden)</summary><ul className="mt-1 space-y-1">{status.receipt.absentRows.map(r => <li key={r.vin}>Stock {r.stock} · VIN {r.vin}</li>)}</ul></details>}
          {status.receipt && !status.receipt.unmatchedRows && <p>Run <code>source</code> again on Cloudways to list the unmatched and missing cars here.</p>}
        </div>}
      </li>}
    </ol>}
    <DailySyncPolicy refreshKey={dailyRefreshKey} />
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => { setDailyRefreshKey(v => v + 1); void refresh(); }}>Refresh status</Button></div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <p>Photos stay private until you approve them for display. Cars missing from the feed are never hidden or deleted.</p>
  </div>;
}
