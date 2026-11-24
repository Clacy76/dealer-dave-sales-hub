import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DemoInventoryManager } from "@/components/demo/DemoInventoryManager";
import { demoKey, trialSession, type TrialSession } from "@/lib/demo/inventory";

const KEY = "diq-public-trial-v1";
export const Route = createFileRoute("/try")({
  head: () => ({ meta: [
    { title: "Try DealerIQ — Self-serve sample showroom" },
    { name: "description", content: "Explore DealerIQ with synthetic used inventory, sample leads, D.A.I.V.E. vehicle chat and a CRM handoff — no sign-up, nothing real is sent." },
    { property: "og:title", content: "Try DealerIQ — Self-serve sample showroom" },
    { property: "og:description", content: "Synthetic inventory, sample leads and a D.A.I.V.E. handoff scenario that stays in your browser." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: TryPage,
});

function TryPage() {
  const [trial, setTrial] = useState<TrialSession | null>(null);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    let stored: TrialSession | null = null;
    try { stored = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* fresh trial */ }
    const r = trialSession(stored, Date.now(), () => crypto.randomUUID());
    if (r.expired && stored) try { sessionStorage.removeItem(demoKey(stored.id, "trial")); } catch { /* ignore */ }
    try { localStorage.setItem(KEY, JSON.stringify(r.session)); } catch { /* memory only */ }
    setExpired(r.expired); setTrial(r.session);
  }, []);
  function restart() {
    if (trial) try { sessionStorage.removeItem(demoKey(trial.id, "trial")); localStorage.removeItem(KEY); } catch { /* ignore */ }
    window.location.reload();
  }
  return <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link to="/" className="font-semibold text-primary">← DealerIQ</Link>
      <div className="flex gap-2"><Button variant="outline" onClick={restart}>Start a fresh trial</Button><Button asChild><Link to="/auth">Sign in</Link></Button></div>
    </div>
    <p className="text-sm text-muted-foreground">All cars, shoppers and leads here are synthetic samples kept only in this browser. Nothing is sent to customers or salespeople, and no billing occurs. {trial && <>This trial resets on {new Date(trial.expires).toLocaleString()}.</>}</p>
    {expired && <p role="status" className="rounded-md border border-warning bg-warning/10 p-3 text-sm">Your previous trial expired, so a fresh one was started.</p>}
    {trial ? <DemoInventoryManager key={trial.id} userId={trial.id} dealershipId="trial" trial /> : <p role="status">Preparing your sample showroom…</p>}
  </main>;
}
