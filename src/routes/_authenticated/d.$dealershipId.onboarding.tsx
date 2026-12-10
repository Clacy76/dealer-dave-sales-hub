import { createFileRoute, Link } from "@tanstack/react-router";
import { isDealerOwner, isDealerStaff } from "@/lib/team/roles";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, CheckCircle2, Download, ArrowRight, ArrowLeft, FileSearch } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Denied } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/lib/use-workspace";
import { useAuth } from "@/lib/auth";
import { pageMeta } from "@/lib/route-meta";
import { onboardingStatus, prepareOnboarding } from "@/lib/onboarding/setup.functions";
import { ONBOARDING_PROVIDERS, setupSchema, storageProvider, reviewAuthorizedFile, type Setup } from "@/lib/onboarding/workflow";
import { downloadSetupPdf } from "@/lib/onboarding/pdf";
import { AGREEMENT_FORM } from "@/lib/onboarding/vw-richardson";
import { FeedAssistant } from "@/components/feeds/FeedAssistant";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/onboarding")({
  head: () => pageMeta("Dealership onboarding — DealerIQ Platform", "Prepare rooftop-specific inventory authorization, provider requests, safe file reviews and activation checks."),
  component: Onboarding,
});
const steps = ["Rooftop & signer", "Provider & delivery", "Authorization", "Import & activation"];
function Onboarding() {
  const { dealershipId } = Route.useParams(); const { roles } = useWorkspace(dealershipId); const { user } = useAuth();
  const load = useServerFn(onboardingStatus); const prepare = useServerFn(prepareOnboarding); const qc = useQueryClient();
  const query = useQuery({ queryKey: ["onboarding", dealershipId, user?.id], queryFn: () => load({ data: { dealershipId } }), enabled: !!user });
  const [step, setStep] = useState(0); const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ legalEntity: "", signer: "", title: "", provider: "DealerSync" as Setup["provider"], providerDealerId: "", path: "provider_request" as Setup["path"], feedUrl: "", format: "csv" as Setup["format"], transport: "webhook_push" as Setup["transport"], photosAuthorized: false, publishPrices: false, scopeConfirmed: false });
  const [packet, setPacket] = useState<Awaited<ReturnType<typeof prepareOnboarding>> | null>(null);
  const [review, setReview] = useState<{ format: string; rows: number; valid: number; errors: number; duplicates: number } | null>(null);
  const [reviewError, setReviewError] = useState("");
  if (!isDealerStaff(roles)) return <Denied message="Inventory access is required for this dealership." />;
  if (query.isPending) return <p role="status">Loading dealership setup…</p>;
  if (query.isError) return <p role="alert" className="text-destructive">Setup status could not be loaded. <Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></p>;
  const dealer = query.data.dealer; const owner = isDealerOwner(roles);
  const field = (name: "legalEntity" | "signer" | "title" | "providerDealerId" | "feedUrl", label: string) => <label className="block min-w-0 space-y-2 text-sm">{label}<Input value={form[name]} maxLength={name === "feedUrl" ? 2000 : 160} onChange={e => { setForm(f => ({ ...f, [name]: e.target.value })); setPacket(null); }} /></label>;
  async function save() {
    const parsed = setupSchema.safeParse({ ...form, dealershipId, signerEmail: user?.email ?? "" });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Complete the authorization fields"); return; }
    setBusy(true);
    try { const result = await prepare({ data: parsed.data }); setPacket(result); await qc.invalidateQueries({ queryKey: ["onboarding", dealershipId] }); toast.success("Setup acknowledgement saved. Agreement remains unsigned; request not sent."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Setup could not be saved"); }
    finally { setBusy(false); }
  }
  return <>
    <PageHeader title={`${dealer.name} · Onboarding`} eyebrow="Inventory launch · 2026-11-11.v2" action={<Badge variant="outline">Automatic activation blocked</Badge>} />
    <nav aria-label="Onboarding steps" className="mb-6 grid gap-2 border-y py-4 sm:grid-cols-4">{steps.map((label, i) => <Button key={label} variant={step === i ? "default" : "ghost"} className="h-auto min-h-11 justify-start whitespace-normal text-left" aria-current={step === i ? "step" : undefined} onClick={() => setStep(i)}>{i + 1}. {label}</Button>)}</nav>
    <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
      <section className="min-w-0 space-y-5" aria-label={steps[step]}>
        <h2 className="text-xl font-semibold">{steps[step]}</h2>
        {!owner && <p className="border-l-4 border-warning p-3 text-sm">Only the dealership owner can save signer and authorization acknowledgements. Staff can review files and readiness.</p>}
        {step === 0 && <fieldset disabled={!owner} className="grid min-w-0 gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><p className="text-sm text-muted-foreground">Store: {dealer.name}</p></div>{field("legalEntity", "Dealer legal entity")}{field("signer", "Authorized signer name")}{field("title", "Signer title")}<label className="space-y-2 text-sm">Verified account email<Input readOnly value={user?.email ?? ""} /></label></fieldset>}
        {step === 1 && <fieldset disabled={!owner} className="min-w-0 space-y-5">
          <label className="block space-y-2 text-sm">Inventory provider<select aria-label="Inventory provider" className="h-11 w-full rounded-md border bg-background px-3" value={form.provider} onChange={e => { setForm(f => ({ ...f, provider: e.target.value as Setup["provider"] })); setPacket(null); }}>{ONBOARDING_PROVIDERS.map(p => <option key={p}>{p}</option>)}</select></label>
          {field("providerDealerId", "Exact provider DealerID / rooftop ID")}
          <fieldset className="space-y-3"><legend className="mb-2 text-sm font-medium">Setup path</legend>{([ ["provider_request", "Ask my provider for direct delivery · No Drive folder"], ["authorized_url", "I have an authorized feed URL"], ["manual_file", "Review an authorized inventory file"] ] as const).map(([value, label]) => <label key={value} className="flex items-center gap-3 text-sm"><input type="radio" name="path" checked={form.path === value} onChange={() => { setForm(f => ({ ...f, path: value, transport: value === "manual_file" ? "manual_file" : value === "provider_request" ? "webhook_push" : "https_pull" })); setPacket(null); }} />{label}</label>)}</fieldset>
          {form.path === "authorized_url" && <>{field("feedUrl", "Authorized HTTPS feed URL")}<p className="text-xs text-muted-foreground">Do not include passwords or tokens in the URL. Saving a URL does not authorize fetching; protected network access remains unconfigured.</p></>}
          {form.path === "provider_request" && <label className="block space-y-2 text-sm">Requested delivery<select aria-label="Requested delivery" className="h-11 w-full rounded-md border bg-background px-3" value={form.transport} onChange={e => { setForm(f => ({ ...f, transport: e.target.value as Setup["transport"] })); setPacket(null); }}><option value="https_pull">HTTPS export / authorized API export</option><option value="webhook_push">Signed HTTPS delivery · not enabled</option><option value="sftp">SFTP · external receiver required</option><option value="manual_file">Manual export file</option></select></label>}
          <label className="block space-y-2 text-sm">Data format<select aria-label="Data format" className="h-11 w-full rounded-md border bg-background px-3" value={form.format} onChange={e => { setForm(f => ({ ...f, format: e.target.value as Setup["format"] })); setPacket(null); }}>{["auto", "csv", "xml", "json"].map(f => <option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
          <p className="border-l-4 border-warning p-3 text-sm">{form.provider === "DealerSync" ? "DealerSync: obtain the provider release and exact DealerID. Existing Hiline delivery stays unchanged; a send notification does not prove receipt." : `${form.provider}: provider-specific release and contract requirements must be confirmed. No direct provider API connection is claimed.`}</p>
        </fieldset>}
        {step === 2 && <div className="space-y-5">
          <p className="text-sm">Draft requires legal review. Typed signer details are a setup acknowledgement, not an electronic signature. Provider-specific releases still apply.</p>
          <fieldset disabled={!owner} className="space-y-4">{([ ["scopeConfirmed", "I am authorized to prepare this read-only inventory request. No customer data or DMS write-back is included."], ["photosAuthorized", "Dealer holds permission to share inventory photos (optional)."], ["publishPrices", "Dealer requests public inventory prices (optional; does not change current visibility)."] ] as const).map(([key, label]) => <label key={key} className="flex items-start gap-3 text-sm"><input className="mt-1 shrink-0" type="checkbox" checked={form[key]} onChange={e => { setForm(f => ({ ...f, [key]: e.target.checked })); setPacket(null); }} />{label}</label>)}</fieldset>
          <Button disabled={!owner || busy || !form.scopeConfirmed} onClick={() => void save()}><CheckCircle2 />{busy ? "Saving…" : "Save setup acknowledgement"}</Button>
          {packet && <div className="space-y-4 border-y py-4"><p role="status" className="text-sm">Saved · unsigned draft · provider request not submitted</p><div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => void downloadSetupPdf(packet.authorization, "DealerIQ-inventory-authorization.pdf", packet).catch(() => toast.error("PDF could not be generated"))}><Download />Authorization PDF</Button><Button variant="outline" onClick={() => void downloadSetupPdf(packet.request, "DealerIQ-provider-request.pdf", packet).catch(() => toast.error("PDF could not be generated"))}><Download />Provider request PDF</Button><Button variant="outline" onClick={() => void downloadSetupPdf(AGREEMENT_FORM.body.replace("Volkswagen of Richardson", dealer.name), "DealerIQ-dealer-agreement-review.pdf", packet).catch(() => toast.error("PDF could not be generated"))}><Download />Dealer agreement draft</Button></div><details><summary className="cursor-pointer text-sm font-medium">Review prepared provider request</summary><pre className="mt-3 whitespace-pre-wrap break-words text-sm">{packet.request}</pre></details></div>}
          <h3 className="font-semibold">Saved acknowledgement history</h3>{query.data.events.length === 0 ? <p className="text-sm text-muted-foreground">None recorded.</p> : <ul className="divide-y text-sm">{query.data.events.map(e => <li key={e.id} className="py-3"><time>{new Date(e.created_at).toLocaleString()}</time> · Prepared only · Not signed or submitted<code className="mt-1 block break-all text-xs text-muted-foreground">{e.id}</code></li>)}</ul>}
        </div>}
        {step === 3 && <div className="space-y-5">
          <label className="block space-y-3 text-sm font-medium">Review CSV / XML / JSON file<input type="file" aria-label="Review inventory file" accept=".csv,.json,.xml,text/csv,application/json,application/xml" className="block max-w-full text-sm" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; setReview(null); setReviewError(""); try { if (file.size > 2_000_000) throw new Error("Review files must be smaller than 2 MB"); const result = reviewAuthorizedFile(await file.text(), form.providerDealerId || undefined); setReview({ format: result.parsed.format, rows: result.parsed.rows.length, valid: result.result.valid.length, errors: result.result.errors.length, duplicates: result.result.duplicates.length }); } catch (error) { setReviewError(error instanceof Error ? error.message : "File review failed"); } }} /></label>
          <p className="text-xs text-muted-foreground">Local preview only. No network request, photo retrieval or inventory change. Every provider review checks the exact rooftop ID when supplied. vAuto CSV/XML support does not imply provider authorization or a known vAuto schema.</p>
          {reviewError && <p role="alert" className="text-sm text-destructive">{reviewError}</p>}{review && <p role="status" className="border-y py-4 text-sm">{review.format.toUpperCase()} · {review.rows} rows · {review.valid} valid · {review.errors} problems · {review.duplicates} duplicates. Preview is not a committed import.</p>}
          <div className="flex flex-wrap gap-3"><Button asChild><Link to="/d/$dealershipId/inventory/import" params={{ dealershipId }}><FileSearch />Review & commit CSV</Link></Button><Button asChild variant="outline"><Link to="/d/$dealershipId/integrations" params={{ dealershipId }}>Feed configuration & credentials</Link></Button><Button asChild variant="outline"><Link to="/d/$dealershipId/team" params={{ dealershipId }}>Staff invitations</Link></Button></div>
          <h3 className="font-semibold">Activation checks · Not enabled</h3><ul className="space-y-3 text-sm">{query.data.readiness.blockers.map(b => <li key={b} className="flex gap-3"><span className="text-warning">○</span>{b}</li>)}</ul>
          <p className="text-sm text-muted-foreground">This checklist does not activate D.A.I.V.E. or authorize printing. Existing dealers and permanent QR destinations are unchanged. New-tenant automatic activation awaits server-enforced provisioning.</p>
          <h3 className="font-semibold">Current feed health</h3>{query.data.sources.length ? <ul className="divide-y text-sm">{query.data.sources.map(s => <li key={s.id} className="py-3"><strong>{s.name}</strong> · {s.status} · Last success: {s.last_success_at ?? "Never"}{s.last_error && <p className="mt-2 text-destructive">A feed error needs review in Integrations.</p>}</li>)}</ul> : <p className="text-sm text-muted-foreground">No feed configured. Prepare the request, then configure it in Integrations.</p>}
        </div>}
        <div className="flex justify-between border-t pt-5"><Button variant="ghost" disabled={step === 0} onClick={() => setStep(s => Math.max(0, s - 1))}><ArrowLeft />Back</Button><Button variant="outline" disabled={step === 3} onClick={() => setStep(s => Math.min(3, s + 1))}>Next<ArrowRight /></Button></div>
      </section>
      <aside className="min-w-0 space-y-5 border-t pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0"><h2 className="flex items-center gap-2 font-semibold"><Bot className="size-5 text-primary" />D.A.I.V.E. · Setup</h2><p className="text-sm text-muted-foreground">{["Start with the store's legal entity and your verified email. I'll keep this request scoped to this rooftop.", "Choose your provider, or use the authorized feed URL path. Never paste a credential in chat.", "Let's prepare the paperwork. Provider approval and a reviewed signed release are separate from this saved acknowledgement.", "Review an authorized file first. We'll keep existing vehicles and QR codes intact; missing cars are not automatically sold or deleted."][step]}</p><FeedAssistant dealershipId={dealershipId} provider={storageProvider(form.provider)} /><p className="text-xs text-muted-foreground">Automatic provider submission, email reminders, secure SFTP receiving and e-sign completion are not connected. Nothing is sent by saving setup.</p></aside>
    </div>
  </>;
}