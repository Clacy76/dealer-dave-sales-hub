import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { approvePhotoCanary, controlPhotoJob, getPhotoCanaryStatus, recordPhotoRights, registerPhotoBridgeKey, revokePhotoBridgeKey } from "@/lib/inventory/photo-canary.functions";

type Status = Awaited<ReturnType<typeof getPhotoCanaryStatus>>;

/** Owner panel for the Cloudways-local photo bridge. Each step reflects saved database state only. */
export function PhotoBridgeCanaryPanel() {
  const statusFn = useServerFn(getPhotoCanaryStatus);
  const registerFn = useServerFn(registerPhotoBridgeKey);
  const revokeFn = useServerFn(revokePhotoBridgeKey);
  const rightsFn = useServerFn(recordPhotoRights);
  const canaryFn = useServerFn(approvePhotoCanary);
  const jobFn = useServerFn(controlPhotoJob);
  const [status, setStatus] = useState<Status | null>(null);
  const [publicKey, setPublicKey] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const statusRef = useRef(statusFn);
  statusRef.current = statusFn;
  const refresh = useCallback(async () => {
    try { const next = await statusRef.current(); console.info("[bridge-panel] status", JSON.stringify(next).slice(0, 200)); setStatus(next); setError(""); } catch (e) { console.warn("[bridge-panel] failed", e); setError("Bridge status could not be read. Owner access is required."); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true); setError("");
    try { await action(); await refresh(); } catch (e) { setError(e instanceof Error && e.message.length < 120 ? e.message : failure); }
    finally { setBusy(false); }
  }

  const canary = status?.jobs.find(j => j.phase === "canary");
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
            {canary.reviewed_at && <p>Approved for display {new Date(canary.reviewed_at).toLocaleString()}. Full import stays locked until reviewed.</p>}
            {["queued", "running"].includes(canary.state) && <Button variant="outline" disabled={busy} onClick={() => void run(() => jobFn({ data: { action: "pause", jobId: canary.id } }), "Pause failed.")}>Pause test</Button>}
          </div>
        </>}
      </li>
    </ol>}
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void refresh()}>Refresh status</Button></div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <p>All 237 cars and the daily schedule stay locked until the three test photos are reviewed.</p>
  </div>;
}
