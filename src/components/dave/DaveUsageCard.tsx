import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Row = { kind: string; calls: number; est_credits: number };
const LABEL: Record<string, string> = { text: "Written answers", tts: "Spoken replies", live: "Live voice sessions" };

function monthStartChicago(): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}-01`;
}

/** Month-to-date estimated Dave AI credits for this dealer, against the owner-set cap. */
export function DaveUsageCard({ dealershipId, isOwner }: { dealershipId: string; isOwner: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [cap, setCap] = useState(""); const [warn, setWarn] = useState("80");
  const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = async () => {
    const [u, b] = await Promise.all([
      supabase.from("dave_usage_monthly").select("kind,calls,est_credits").eq("dealership_id", dealershipId).eq("month", monthStartChicago()),
      supabase.from("dave_budgets").select("monthly_cap_credits,warn_pct").eq("dealership_id", dealershipId).maybeSingle(),
    ]);
    setRows((u.data ?? []).map((r) => ({ ...r, est_credits: Number(r.est_credits) })));
    if (b.data) { setCap(b.data.monthly_cap_credits == null ? "" : String(b.data.monthly_cap_credits)); setWarn(String(b.data.warn_pct)); }
  };
  useEffect(() => { void load(); }, [dealershipId]);
  const total = rows.reduce((s, r) => s + r.est_credits, 0);
  const capN = cap.trim() === "" ? null : Number(cap);
  const save = async () => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("set_dave_budget", { _dealership: dealershipId, _cap: capN as number, _warn_pct: Number(warn) });
    setBusy(false); setMsg(error ? error.message : "Budget saved."); if (!error) void load();
  };
  return (
    <section className="rounded-lg border border-border bg-card/80 p-4 text-card-foreground backdrop-blur" aria-labelledby="dave-usage-h">
      <h2 id="dave-usage-h" className="text-lg font-semibold">D.A.I.V.E. AI usage this month</h2>
      <p className="text-sm text-muted-foreground">Estimated credits (Central time month). Exact billing is in the project's AI usage logs.</p>
      <ul className="mt-3 space-y-1 text-base">
        {(["text", "tts", "live"] as const).map((k) => { const r = rows.find((x) => x.kind === k); return (
          <li key={k} className="flex justify-between"><span>{LABEL[k]} ({r?.calls ?? 0})</span><span className="font-medium">{(r?.est_credits ?? 0).toFixed(2)}</span></li>); })}
        <li className="flex justify-between border-t border-border pt-1 font-semibold"><span>Total</span><span>{total.toFixed(2)}{capN != null ? ` of ${capN}` : " · no cap"}</span></li>
      </ul>
      {isOwner ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div><Label htmlFor="dave-cap">Monthly cap (credits, blank = none)</Label><Input id="dave-cap" inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} /></div>
          <div><Label htmlFor="dave-warn">Warn managers at (%)</Label><Input id="dave-warn" inputMode="numeric" value={warn} onChange={(e) => setWarn(e.target.value)} /></div>
          <Button onClick={save} disabled={busy || (capN != null && Number.isNaN(capN))}>Save budget</Button>
        </div>
      ) : <p className="mt-3 text-sm">Only the dealership owner can change the cap.</p>}
      <p className="mt-2 text-sm text-muted-foreground">At the cap D.A.I.V.E. stops paid AI: spoken replies use the phone's free voice, live voice is paused, and customers are asked to leave details.</p>
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </section>
  );
}
