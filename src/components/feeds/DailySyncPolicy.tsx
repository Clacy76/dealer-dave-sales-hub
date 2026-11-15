import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getDailySyncPolicy, saveDailySyncPolicy } from "@/lib/inventory/daily-sync.functions";

export function DailySyncPolicy({ refreshKey = 0 }: { refreshKey?: number }) {
  const get = useServerFn(getDailySyncPolicy), save = useServerFn(saveDailySyncPolicy);
  const [p, setP] = useState({ enabled: false, updatePrice: true, updateMileage: true, addNew: false, presentAvailable: false, flagMissing: false, photos: "covers" as "off" | "covers" | "galleries", autoApprove: false, confirmation: "" });
  const [status, setStatus] = useState<Awaited<ReturnType<typeof getDailySyncPolicy>>>(null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { void get().then(r => { setStatus(r); if (r) setP(v => ({ ...v, enabled: r.enabled, updatePrice: r.update_price, updateMileage: r.update_mileage, addNew: r.add_new, presentAvailable: r.present_available, flagMissing: r.flag_missing, photos: r.photos as typeof v.photos, autoApprove: r.auto_approve })); }).catch(() => setError("Daily status unavailable")); }, [get, refreshKey]);
  const phrase = p.autoApprove ? "ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS" : "ENABLE DAILY HILINE SYNC";
  const needsConfirmation = p.enabled || p.autoApprove;
  const confirmationMatches = p.confirmation === phrase;
  return <section aria-label="Daily HiLine sync" className="space-y-3 border-t pt-4">
    <h3 className="font-semibold">Daily HiLine sync · 2:35 AM Central</h3>
    <p>Policy {status?.enabled ? "enabled" : "not enabled"} · Last inventory success {status?.last_success_at ? new Date(status.last_success_at).toLocaleString() : "none"}</p>
    {status?.last_error && <p role="alert" className="text-destructive">{status.last_error}</p>}
    <div className="grid gap-2 sm:grid-cols-2">{([
      ["enabled", "Enable recurring sync"], ["updatePrice", "Update feed prices"], ["updateMileage", "Update feed mileage"], ["addNew", "Add new VIN + stock vehicles"],
      ["presentAvailable", "Treat new feed cars as available; keep saved sold/hidden/pending states"], ["flagMissing", "Flag missing cars for review only; retain all cars"], ["autoApprove", "Automatically approve future daily photos for display"],
    ] as const).map(([k, label]) => <label key={k} className="flex items-start gap-2"><input type="checkbox" checked={p[k]} onChange={e => setP(v => ({ ...v, [k]: e.target.checked }))} />{label}</label>)}</div>
    <label className="flex flex-wrap items-center gap-2">Daily photos <select className="rounded-md border bg-background p-2 text-foreground" value={p.photos} onChange={e => setP(v => ({...v, photos: e.target.value as typeof v.photos}))}><option value="off">Off</option><option value="covers">New or changed covers</option><option value="galleries">New or changed full galleries</option></select></label>
    <p>Missing cars are never deleted, hidden or marked sold. Existing manual overrides remain protected. Photo display approval stays manual unless separately selected above.</p>
    <div className="space-y-2">
      <label htmlFor="daily-sync-confirmation" className="font-semibold">Owner confirmation{needsConfirmation ? " · Required" : " · Not required while disabled"}</label>
      {needsConfirmation && <p id="daily-sync-required-phrase" className="break-words font-semibold">Required phrase: <span>{phrase}</span></p>}
      <Input id="daily-sync-confirmation" aria-label="Daily sync confirmation" aria-describedby="daily-sync-confirmation-status" aria-invalid={needsConfirmation && p.confirmation.length > 0 && !confirmationMatches} autoComplete="off" placeholder="Enter the required phrase" value={p.confirmation} onChange={e => setP(v => ({ ...v, confirmation: e.target.value }))} />
      <p id="daily-sync-confirmation-status" role="status" className={needsConfirmation && !confirmationMatches ? "text-destructive" : "text-foreground"}>
        {busy ? "Saving policy…" : needsConfirmation ? confirmationMatches ? "Confirmation matches. Ready to save." : p.confirmation ? "Confirmation does not match. Use the exact phrase shown above, including capital letters and spaces." : "Confirmation is empty. The gray text inside the field is a placeholder, not your confirmation." : "Recurring sync is disabled. You can save without a confirmation phrase."}
      </p>
    </div>
    <Button disabled={busy || (needsConfirmation && !confirmationMatches)} onClick={() => { setBusy(true); setError(""); void save({ data: p }).then(() => get()).then(r => { setStatus(r); setP(v => ({ ...v, confirmation: "" })); }).catch(e => setError(e instanceof Error ? e.message : "Save failed")).finally(() => setBusy(false)); }}>Save daily policy</Button>
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </section>;
}