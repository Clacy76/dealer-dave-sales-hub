import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, ExternalLink, Lock, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AGREEMENT_FORM, CHECKLIST, DEALER_NAME, FEED_FORM, FORMS_VERSION, VIP_REDEEM_URL, sha256Hex } from "@/lib/onboarding/vw-richardson";

export const Route = createFileRoute("/onboarding/vw-richardson")({
  head: () => ({ meta: [
    { title: `${DEALER_NAME} onboarding — DealerIQ 2.0` },
    { name: "description", content: `Onboarding checklist and printable forms for ${DEALER_NAME} on DealerIQ 2.0.` },
    { property: "og:title", content: `${DEALER_NAME} — DealerIQ onboarding` },
    { property: "og:description", content: "Agreement, inventory feed authorization, team, QR printing and D.A.I.V.E. testing steps." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: Onboarding,
});

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

async function printForm(form: { title: string; body: string }) {
  const w = window.open("", "_blank");
  if (!w) return;
  const hash = await sha256Hex(form.body);
  const printed = new Date().toISOString();
  w.document.write(`<!doctype html><title>${esc(form.title)}</title><style>@page{margin:16mm}body{font:12px/1.55 Georgia,serif;color:#111}h1{font:700 18px Arial,sans-serif;border-bottom:2px solid #111;padding-bottom:6px}pre{white-space:pre-wrap;font:inherit}.audit{margin-top:24px;border-top:1px solid #999;padding-top:8px;font:10px Arial,sans-serif;color:#444}</style><h1>DealerIQ — ${esc(form.title)}</h1><pre>${esc(form.body)}</pre><div class="audit">Audit trail — Form version ${FORMS_VERSION} · Document SHA-256 ${hash} · Printed ${printed} · Status: UNSIGNED. A signature is valid only on this exact text; record signer, date and method in the DealerIQ agreement record.</div>`);
  w.document.close();
  setTimeout(() => w.print(), 300);
}

function Onboarding() {
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem("vwr-onboarding") || "{}")); } catch { /* ignore */ } }, []);
  const toggle = (id: string) => setDone((d) => { const n = { ...d, [id]: !d[id] }; localStorage.setItem("vwr-onboarding", JSON.stringify(n)); return n; });
  const groups = [...new Set(CHECKLIST.map((c) => c.group))];
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-4 py-10 space-y-8">
        <header className="space-y-2">
          <p className="text-sm uppercase tracking-widest text-primary">DealerIQ 2.0 · VIP onboarding</p>
          <h1 className="text-3xl font-bold">Welcome, {DEALER_NAME}</h1>
          <p className="text-muted-foreground">Work through these steps with Curtis. Nothing goes live and no inventory is pulled until the agreement and feed authorization are signed.</p>
        </header>

        <section className="rounded-lg border bg-card p-5 space-y-3">
          <h2 className="text-lg font-semibold flex items-center gap-2"><Lock className="h-4 w-4" /> Step 1 — Your VIP access code</h2>
          <p className="text-sm text-muted-foreground">Curtis sends your private code directly. It works only with your dealership's work email. Enter both at the VIP page to see your terms and sign.</p>
          <Button asChild><a href={VIP_REDEEM_URL} target="_blank" rel="noreferrer">Open the VIP page <ExternalLink className="ml-1 h-4 w-4" /></a></Button>
        </section>

        <section className="rounded-lg border bg-card p-5 space-y-3">
          <h2 className="text-lg font-semibold">Forms to review and sign</h2>
          <p className="text-sm text-muted-foreground">Print or save as PDF. Each copy carries a version and fingerprint so the signed text can be matched later. Neither form has been signed yet.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => printForm(AGREEMENT_FORM)}><Printer className="mr-1 h-4 w-4" /> Dealer Agreement</Button>
            <Button variant="outline" onClick={() => printForm(FEED_FORM)}><Printer className="mr-1 h-4 w-4" /> Inventory Feed Authorization</Button>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Onboarding checklist</h2>
          {groups.map((g) => (
            <div key={g} className="rounded-lg border bg-card">
              <h3 className="px-4 pt-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{g}</h3>
              <ul>{CHECKLIST.filter((c) => c.group === g).map((c) => (
                <li key={c.id} className="flex gap-3 border-t px-4 py-3 first:border-t-0">
                  <button aria-label={`Mark ${c.title}`} onClick={() => toggle(c.id)} className="mt-0.5 text-primary">{done[c.id] ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}</button>
                  <div className="flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{c.title}</span>{c.status === "Blocked" && <Badge variant="secondary">Waits on earlier steps</Badge>}</div>
                    <p className="text-sm text-muted-foreground">{c.detail}</p><p className="text-xs text-muted-foreground">Owner: {c.owner}</p></div>
                </li>))}</ul>
            </div>))}
          <p className="text-xs text-muted-foreground">Check marks are saved on this device only, as a personal reminder.</p>
        </section>
      </div>
    </main>
  );
}
