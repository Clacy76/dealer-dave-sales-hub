import { createFileRoute, Link } from "@tanstack/react-router";
import { isDealerOwner } from "@/lib/team/roles";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Eye, Globe, History, Plus, Search, Settings2, Upload } from "lucide-react";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { FeedAssistant } from "@/components/feeds/FeedAssistant";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { pageMeta } from "@/lib/route-meta";
import { IMPORT_FIELDS } from "@/lib/inventory/csv";
import { PROVIDERS, TRANSPORTS, type ProviderId, type Transport } from "@/lib/feeds/providers";
import { safeFeedUrl } from "@/lib/feeds/security";
import { saveFeedSecret, testFeed, runFeedNow } from "@/lib/feeds/feeds.functions";
import { LIVE_FEED_INGESTION_ENABLED } from "@/lib/release-gates";
import { DirectFeedSetup } from "@/components/feeds/DirectFeedSetup";
import { ShadowCsvCheck } from "@/components/feeds/ShadowCsvCheck";
import { SftpFeedSetup } from "@/components/feeds/SftpFeedSetup";
import { CloudwaysBridgeSetup } from "@/components/feeds/CloudwaysBridgeSetup";
import { dealerSyncBridgeVisible, feedsForDealership, providerVisible, visibleProviders } from "@/lib/feeds/provider-visibility";
import { PhotoCsvReview } from "@/components/feeds/PhotoCsvReview";
import { HILINE_PHOTO_DEALERSHIP } from "@/lib/inventory/photo-csv";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/integrations")({
  validateSearch: (search: Record<string, unknown>): { q?: string; status?: string; type?: string; source?: string } => ({
    ...(typeof search["q"] === "string" && search["q"] ? { q: search["q"] } : {}),
    ...(typeof search["status"] === "string" && search["status"] ? { status: search["status"] } : {}),
    ...(typeof search["type"] === "string" && search["type"] ? { type: search["type"] } : {}),
    ...(typeof search["source"] === "string" && search["source"] ? { source: search["source"] } : {}),
  }),
  head: () => pageMeta("Inventory import — DealerIQ Platform", "Import inventory with CSV today, or set up an automatic feed for this dealership."),
  component: Integrations,
});

type Source = Database["public"]["Tables"]["feed_sources"]["Row"];
type Run = Database["public"]["Tables"]["feed_runs"]["Row"];
type Preview = Awaited<ReturnType<typeof testFeed>>;
const STATUS: Record<string, string> = { draft: "Draft", pending_approval: "Waiting for owner approval", active: "Active", paused: "Paused", error: "Stopped after repeated failures" };
const FIELDS = IMPORT_FIELDS.filter(f => !["external_vehicle_id", "external_dealer_id", "original_vehicle_url"].includes(f.key));
const providerLabel = (id: ProviderId, dealerSyncOnly: boolean) => dealerSyncOnly && id === "custom" ? "DealerSync" : id === "custom" ? "DealerSync / other" : (PROVIDERS.find(p => p.id === id)?.name ?? id);

function Integrations() {
  const { dealershipId } = Route.useParams();
  return <DealershipIntegrations key={dealershipId} dealershipId={dealershipId} />;
}

function DealershipIntegrations({ dealershipId }: { dealershipId: string }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { roles, dealership, platformAdmin } = useWorkspace(dealershipId);
  const manager = isManager(roles);
  const owner = isDealerOwner(roles);
  const canApprove = owner || platformAdmin;
  const providers = visibleProviders(dealershipId);
  const showVAuto = providerVisible(dealershipId, "vauto");
  const dealerSyncOnly = providers.length === 1 && providers[0]?.id === "custom";
  const qc = useQueryClient();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [creating, setCreating] = useState<ProviderId | null>(null);
  const [transport, setTransport] = useState<Exclude<Transport, "manual_file">>("https_pull");
  const [showSftp, setShowSftp] = useState(false);
  const { data: sources = [] } = useQuery({ queryKey: ["feed-sources", dealershipId], queryFn: async () => { const { data, error } = await supabase.from("feed_sources").select("*").eq("dealership_id", dealershipId).order("created_at"); if (error) throw error; return data; } });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["feed-sources", dealershipId] }); void qc.invalidateQueries({ queryKey: ["feed-runs"] }); void qc.invalidateQueries({ queryKey: ["sftp-feed", dealershipId] }); };
  const scopedSources = feedsForDealership(dealershipId, sources);
  const visibleSources = scopedSources.filter(s => providerVisible(dealershipId, s.provider));
  const sftpSources = visibleSources.filter(s => s.transport === "sftp");
  const filteredSources = visibleSources.filter(s =>
    (!search.q || `${s.name} ${s.provider} ${s.transport}`.toLowerCase().includes(search.q.toLowerCase())) &&
    (!search.status || s.status === search.status) && (!search.type || s.transport === search.type));
  const selectedSource = visibleSources.find(s => s.id === search.source);
  const showDealerSync = dealerSyncBridgeVisible(dealershipId, scopedSources);
  const selectedProvider = creating && providerVisible(dealershipId, creating) ? creating : null;
  const sftpProvider = (selectedProvider ?? (selectedSource?.provider as ProviderId | undefined) ?? (sftpSources[0]?.provider as ProviderId | undefined) ?? "custom");
  const hasAdvanced = manager || owner;
  const showSftpPanel = manager && (showSftp || transport === "sftp" || selectedSource?.transport === "sftp");
  const syncLabel = LIVE_FEED_INGESTION_ENABLED ? "Automatic sync available for approved feeds" : "Automatic sync off · use CSV until live feeds are enabled";

  function openWizard() {
    void navigate({ search: prev => ({ ...prev, source: "" }) });
    setWizardOpen(true);
    setWizardStep(1);
    setCreating(null);
    setTransport("https_pull");
    setShowSftp(false);
  }
  function closeWizard() {
    setShowSftp(false);
    setWizardOpen(false);
    setWizardStep(1);
    setCreating(null);
    setTransport("https_pull");
  }
  function pickProvider(id: ProviderId) {
    if (!providerVisible(dealershipId, id)) return;
    setCreating(id);
    setWizardStep(2);
  }
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedProvider || transport === "sftp") return;
    const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "").trim();
    if (transport === "https_pull" && !safeFeedUrl(g("url"))) { toast.error("Enter a public https feed URL (no IP addresses or logins in the URL)."); return; }
    const { error } = await supabase.from("feed_sources").insert({
      dealership_id: dealershipId, name: g("name"), provider: selectedProvider, transport, url: transport === "https_pull" ? g("url") : null,
      format: g("format") as "auto", auth_type: transport === "https_pull" ? (g("auth") as "none") : "none", auth_header_name: g("header") || null,
      schedule_minutes: Number(g("schedule")) || 360, import_mode: g("mode") as "upsert",
    } as never);
    if (error) { toast.error(error.message); return; }
    toast.success("Feed saved as a draft. Add the credential, then test it.");
    closeWizard(); refresh();
  }

  return (
    <>
      <PageHeader
        title="Inventory import"
        description={`${dealership?.name ?? "Selected dealership"} · Import cars today, or connect a recurring feed for this rooftop only.`}
        action={<Button asChild variant="outline"><Link to="/d/$dealershipId/onboarding" params={{ dealershipId }}>Guided onboarding</Link></Button>}
      />

      <nav className="mb-7 grid grid-cols-1 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-3" aria-label="Inventory import methods">
        <Link className="flex items-center justify-center gap-2 rounded-lg px-3 py-3 text-sm text-muted-foreground transition-colors hover:bg-background" to="/d/$dealershipId/inventory/import" params={{ dealershipId }}><Upload className="size-4 shrink-0" />Direct CSV Upload</Link>
        <Link className="flex items-center justify-center gap-2 rounded-lg bg-background px-3 py-3 text-sm font-medium shadow-xs" to="/d/$dealershipId/integrations" params={{ dealershipId }} search={search} aria-current="page"><Settings2 className="size-4 shrink-0" />SFTP Import</Link>
        <Link className="flex items-center justify-center gap-2 rounded-lg px-3 py-3 text-sm text-muted-foreground transition-colors hover:bg-background" to="/d/$dealershipId/inventory/scrape" params={{ dealershipId }}><Globe className="size-4 shrink-0" />Website Scrape</Link>
      </nav>

      <section className="mb-8 space-y-5" aria-label="Import configurations">
        <div>
          <h2 className="text-xl font-semibold">SFTP &amp; feed import configuration</h2>
          <p className="mt-1 text-sm text-muted-foreground">Manage inventory connections for {dealership?.name ?? "this dealership"}.</p>
        </div>
        <div className="grid gap-3 sm:flex sm:items-end sm:justify-between">
          <div className="min-w-0"><h3 className="font-semibold">Import configurations</h3><p className="mt-1 text-sm text-muted-foreground">Select a connection to edit, preview or import.</p></div>
          {manager && <Button onClick={openWizard}><Plus className="size-4" />New configuration</Button>}
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="relative min-w-0"><span className="sr-only">Search connections</span><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search connections…" value={search.q ?? ""} onChange={e => void navigate({ search: prev => ({ ...prev, q: e.target.value }), replace: true })} /></label>
          <label className="sr-only" htmlFor="feed-status-filter">Connection status</label>
          <select id="feed-status-filter" className="h-10 rounded-md border border-border bg-background px-3 text-sm" value={search.status ?? ""} onChange={e => void navigate({ search: prev => ({ ...prev, status: e.target.value }) })}><option value="">Status: All</option>{Object.entries(STATUS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          <label className="sr-only" htmlFor="feed-type-filter">Connection type</label>
          <select id="feed-type-filter" className="h-10 rounded-md border border-border bg-background px-3 text-sm" value={search.type ?? ""} onChange={e => void navigate({ search: prev => ({ ...prev, type: e.target.value }) })}><option value="">Type: All</option><option value="sftp">SFTP</option><option value="https_pull">HTTPS</option><option value="webhook_push">Webhook</option><option value="manual_file">Manual file</option></select>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-left text-sm" aria-label="Inventory connections">
            <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground"><tr>{["Source name & type", "Status", "Sync frequency", "Last sync", "Imported rows", "Quick actions"].map(label => <th key={label} className="px-4 py-4 font-medium">{label}</th>)}</tr></thead>
            <tbody>{filteredSources.map(s => <ConnectionRow key={s.id} source={s} dealershipId={dealershipId} manager={manager} onOpen={() => { closeWizard(); setShowSftp(false); void navigate({ search: prev => ({ ...prev, source: s.id }) }); }} />)}
              {filteredSources.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">{visibleSources.length ? "No connections match these filters." : "No connections yet. Add a configuration to get started."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><p>Showing {filteredSources.length} of {visibleSources.length} connections</p><Button asChild variant="ghost" size="sm"><Link to="/d/$dealershipId/inventory/imports" params={{ dealershipId }}><History className="size-4" />Import history</Link></Button></div>
        <p className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground" role="status">{syncLabel}. Saved drafts and test previews do not change inventory.</p>
        {!manager && <p className="text-sm text-muted-foreground">Ask a store manager or owner to manage connections.</p>}
        {manager && selectedSource && <div className="flex items-center justify-between gap-3 border-t border-border pt-4"><h3 className="min-w-0 truncate font-semibold">{selectedSource.name}</h3><Button variant="outline" onClick={() => { setShowSftp(false); closeWizard(); void navigate({ search: prev => ({ ...prev, source: "" }) }); }}>Back to configurations</Button></div>}
        {search.source && !selectedSource && <p role="status" className="text-sm text-muted-foreground">This connection is unavailable for this dealership.</p>}
        {manager && wizardOpen && (
          <section className="space-y-5 rounded-lg border bg-card p-5" aria-label="Feed setup wizard">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Step {wizardStep} of 2 · {wizardStep === 1 ? "Who sends inventory?" : "How does it arrive?"}</p>
              <Button type="button" variant="ghost" size="sm" onClick={closeWizard}>Cancel</Button>
            </div>

            {wizardStep === 1 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {providers.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className="rounded-md border px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => pickProvider(p.id)}
                  >
                    <span className="font-semibold">{providerLabel(p.id, dealerSyncOnly)}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{p.ask[0]}</span>
                  </button>
                ))}
              </div>
            )}

            {wizardStep === 2 && selectedProvider && transport !== "sftp" && (
              <form onSubmit={create} className="grid gap-4 md:grid-cols-2">
                <p className="text-sm text-muted-foreground md:col-span-2">
                  Setting up <b>{providerLabel(selectedProvider, dealerSyncOnly)}</b>.{" "}
                  <button type="button" className="underline" onClick={() => { setWizardStep(1); setCreating(null); setShowSftp(false); }}>Change source</button>
                </p>
                <label className="text-sm">Feed name<Input name="name" required maxLength={120} defaultValue={`${providerLabel(selectedProvider, dealerSyncOnly)} inventory`} /></label>
                <label className="text-sm">How it arrives
                  <select
                    name="transport"
                    className="mt-1 block h-9 w-full rounded-md border bg-background px-2"
                    value={transport}
                    onChange={e => {
                      const next = e.target.value as Exclude<Transport, "manual_file">;
                      setTransport(next);
                      if (next === "sftp") setShowSftp(true);
                    }}
                  >
                    <option value="https_pull">HTTPS link (CSV, JSON, or XML)</option>
                    <option value="webhook_push">Provider pushes to our webhook</option>
                    <option value="sftp">SFTP file drop</option>
                  </select>
                </label>
                {transport === "https_pull" && <label className="text-sm md:col-span-2">Feed URL<Input name="url" placeholder="https://provider.example.com/exports/inventory.csv" /></label>}
                {transport === "https_pull" && (
                  <>
                    <label className="text-sm">Format<select name="format" className="mt-1 block h-9 w-full rounded-md border bg-background px-2" defaultValue="auto"><option value="auto">Detect automatically</option><option value="csv">CSV</option><option value="json">JSON</option><option value="xml">XML</option></select></label>
                    <label className="text-sm">Login type<select name="auth" className="mt-1 block h-9 w-full rounded-md border bg-background px-2" defaultValue="none"><option value="none">None</option><option value="bearer">Token (Bearer)</option><option value="basic">Username and password</option><option value="header">API key header</option></select></label>
                    <label className="text-sm">API key header name (if used)<Input name="header" placeholder="X-API-Key" pattern="[A-Za-z0-9-]{1,64}" /></label>
                    <label className="text-sm">Check every<select name="schedule" className="mt-1 block h-9 w-full rounded-md border bg-background px-2" defaultValue="360"><option value="60">1 hour</option><option value="180">3 hours</option><option value="360">6 hours</option><option value="720">12 hours</option><option value="1440">Day</option></select></label>
                  </>
                )}
                {transport === "webhook_push" && <input type="hidden" name="format" value="auto" />}
                {transport === "webhook_push" && <input type="hidden" name="schedule" value="360" />}
                <label className="text-sm md:col-span-2">When a vehicle is missing from the feed
                  <select name="mode" className="mt-1 block h-9 w-full rounded-md border bg-background px-2" defaultValue="upsert">
                    <option value="upsert">Do nothing (partial file)</option>
                    <option value="snapshot">Flag for review (full inventory file; never auto-delete or mark sold)</option>
                  </select>
                </label>
                <p className="text-xs text-muted-foreground md:col-span-2">Drafts never change inventory until an owner approves. Choose SFTP above for folder/file-drop imports.</p>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Button type="submit">Save draft</Button>
                  <Button type="button" variant="ghost" onClick={() => setWizardStep(1)}>Back</Button>
                </div>
              </form>
            )}

            {wizardStep === 2 && selectedProvider && transport === "sftp" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  SFTP import for <b>{providerLabel(selectedProvider, dealerSyncOnly)}</b>.{" "}
                  <button type="button" className="underline" onClick={() => { setWizardStep(1); setCreating(null); setShowSftp(false); setTransport("https_pull"); }}>Change source</button>
                  {" · "}
                  <button type="button" className="underline" onClick={() => { setTransport("https_pull"); setShowSftp(false); }}>Use HTTPS / webhook instead</button>
                </p>
              </div>
            )}
          </section>
        )}

        {showSftpPanel && (
          <SftpFeedSetup
            key={`sftp-setup-${dealershipId}-${selectedSource?.id ?? sftpProvider}`}
            {...(selectedSource?.transport === "sftp" ? { sourceId: selectedSource.id } : {})}
            dealershipId={dealershipId}
            provider={sftpProvider}
            canApprove={canApprove}
            onChanged={refresh}
          />
        )}
        {manager && selectedSource && selectedSource.transport !== "sftp" && <SourceCard key={selectedSource.id} source={selectedSource} dealershipId={dealershipId} manager={manager} owner={owner} onChange={refresh} />}
      </section>

      {hasAdvanced && (
        <Accordion type="single" collapsible className="mb-8 border-t">
          <AccordionItem value="advanced">
            <AccordionTrigger className="text-base font-semibold">Advanced setup</AccordionTrigger>
            <AccordionContent className="space-y-6">
              <p className="text-sm text-muted-foreground">Bridge, direct intake, and review tools for this dealership only. Use Connect SFTP above for folder imports. These tools do not replace CSV upload and do not turn on live imports by themselves.</p>
              {owner && showDealerSync && <CloudwaysBridgeSetup dealershipId={dealershipId} sources={scopedSources} onChanged={refresh} provider="DealerSync" />}
              {owner && showVAuto && <CloudwaysBridgeSetup dealershipId={dealershipId} sources={visibleSources} onChanged={refresh} provider="vAuto" />}
              {manager && <DirectFeedSetup dealershipId={dealershipId} />}
              {owner && <ShadowCsvCheck dealershipId={dealershipId} />}
              {owner && dealershipId === HILINE_PHOTO_DEALERSHIP && <PhotoCsvReview key={`photo-${dealershipId}`} dealershipId={dealershipId} />}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </>
  );
}

function ConnectionRow({ source: s, dealershipId, manager, onOpen }: { source: Source; dealershipId: string; manager: boolean; onOpen: () => void }) {
  const { data: lastImport } = useQuery({
    queryKey: ["feed-runs", s.id, "last-import"],
    queryFn: async () => {
      const { data, error } = await supabase.from("feed_runs").select("valid_rows").eq("source_id", s.id).eq("dealership_id", dealershipId).eq("status", "succeeded").not("import_id", "is", null).order("finished_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  return <tr className="border-b border-border last:border-0">
    <td className="px-4 py-5"><div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Globe className="size-5" /></span><div className="min-w-0"><p className="font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{TRANSPORTS.find(t => t.id === s.transport)?.label ?? s.transport}</p></div></div></td>
    <td className="px-4 py-5"><Badge variant={s.status === "active" ? "default" : s.status === "error" ? "destructive" : "outline"}>{STATUS[s.status] ?? s.status}</Badge></td>
    <td className="px-4 py-5">{s.transport === "webhook_push" ? "On delivery" : s.schedule_minutes >= 1440 ? "Once a day" : `Every ${s.schedule_minutes} minutes`}<span className="mt-1 block text-xs text-muted-foreground">{s.status === "active" && LIVE_FEED_INGESTION_ENABLED ? "Enabled" : "Not running"}</span></td>
    <td className="px-4 py-5 text-muted-foreground">{s.last_success_at ? new Date(s.last_success_at).toLocaleString() : "Never imported"}</td>
    <td className="px-4 py-5 font-medium">{lastImport?.valid_rows ?? "—"}</td>
    <td className="px-4 py-5"><div className="flex gap-1"><Button variant="ghost" size="icon" disabled={!manager} aria-label={`Edit ${s.name}`} title="Edit configuration" onClick={onOpen}><Settings2 className="size-4" /></Button><Button variant="ghost" size="icon" disabled={!manager} aria-label={`View ${s.name}`} title="View details and import controls" onClick={onOpen}><Eye className="size-4" /></Button></div></td>
  </tr>;
}

function SourceCard({ source: s, dealershipId, manager, owner, onChange }: { source: Source; dealershipId: string; manager: boolean; owner: boolean; onChange: () => void }) {
  const saveSecret = useServerFn(saveFeedSecret); const test = useServerFn(testFeed); const run = useServerFn(runFeedNow);
  const [credential, setCredential] = useState(""); const [webhookSecret, setWebhookSecret] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null); const [busy, setBusy] = useState(""); const [sample, setSample] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>((s.mapping ?? {}) as Record<string, string>);
  const { data: runs = [] } = useQuery({ queryKey: ["feed-runs", s.id], queryFn: async () => { const { data } = await supabase.from("feed_runs").select("*").eq("source_id", s.id).order("started_at", { ascending: false }).limit(10); return (data ?? []) as Run[]; } });
  const act = async (label: string, fn: () => Promise<void>) => { setBusy(label); try { await fn(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } finally { setBusy(""); onChange(); } };
  const update = (patch: Partial<Source>, msg: string) => act("update", async () => { const { error } = await supabase.from("feed_sources").update(patch as never).eq("id", s.id).eq("dealership_id", dealershipId); if (error) throw error; toast.success(msg); });
  const webhookUrl = typeof window !== "undefined" ? `${window.location.origin}/api/public/feeds/${s.id}` : "";
  const headers = preview?.ok ? preview.headers : undefined;
  const lastFailure = runs.find(r => r.status === "failed");

  return (
    <article className="rounded-lg border bg-card p-5" aria-label={s.name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-semibold">{s.name}</h3><p className="text-xs text-muted-foreground">{PROVIDERS.find(p => p.id === s.provider)?.name} · {TRANSPORTS.find(t => t.id === s.transport)?.label}{s.url ? ` · ${new URL(s.url).host}` : ""}</p></div>
        <Badge variant={s.status === "active" ? "default" : s.status === "error" ? "destructive" : "outline"}>{STATUS[s.status]}</Badge>
      </div>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
        <div><dt className="text-muted-foreground">Last success</dt><dd>{s.last_success_at ? new Date(s.last_success_at).toLocaleString() : "Never"}</dd></div>
        <div><dt className="text-muted-foreground">Next check</dt><dd>{s.status === "active" && s.transport === "https_pull" && s.next_run_at ? new Date(s.next_run_at).toLocaleString() : "—"}</dd></div>
        <div><dt className="text-muted-foreground">Failures in a row</dt><dd>{s.consecutive_failures}</dd></div>
        <div><dt className="text-muted-foreground">Credential</dt><dd>{s.transport === "webhook_push" ? (s.has_webhook_secret ? "Signing secret set" : "No signing secret") : s.transport === "sftp" ? (s.has_credential ? "Saved securely" : "Missing") : s.auth_type === "none" ? "Not needed" : s.has_credential ? "Saved securely" : "Missing"}</dd></div>
      </dl>
      {s.last_error && <p className="mt-3 rounded-md border border-destructive/40 p-2 text-sm text-destructive" role="alert">Last error: {s.last_error}</p>}

      <fieldset disabled={!manager || !!busy} className="mt-4 space-y-4">
        {s.transport === "https_pull" && s.auth_type !== "none" && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">{s.auth_type === "basic" ? "username:password" : "Token / API key"}<Input type="password" autoComplete="off" value={credential} onChange={e => setCredential(e.target.value)} className="w-80" /></label>
            <Button variant="outline" disabled={!credential} onClick={() => act("secret", async () => { await saveSecret({ data: { sourceId: s.id, credential } }); setCredential(""); toast.success("Credential saved securely. It can't be viewed again."); })}>Save credential</Button>
          </div>
        )}
        {s.transport === "webhook_push" && (
          <div className="space-y-2 text-sm">
            <p>Address pattern for this source · Not an approved delivery destination. Do not send credentials or start delivery until private staging and acceptance are approved. Headers: <code>X-DealerIQ-Timestamp</code>, <code>X-DealerIQ-Delivery</code> and <code>X-DealerIQ-Signature</code>.</p>
            <code className="block break-all rounded bg-muted p-2 text-xs">{webhookUrl}</code>
            <Button variant="outline" disabled={!LIVE_FEED_INGESTION_ENABLED} onClick={() => act("secret", async () => { const r = await saveSecret({ data: { sourceId: s.id, rotateWebhookSecret: true } }); setWebhookSecret(r.webhookSecret); })}>{s.has_webhook_secret ? "Replace signing secret" : "Create signing secret"}</Button>
            {webhookSecret && <p className="rounded border p-2 text-xs" role="status">Copy now. It won't be shown again: <code className="break-all">{webhookSecret}</code></p>}
          </div>
        )}

        <label className="block text-sm">Upload an authorized CSV or XML file for preview<input aria-label="Feed preview CSV or XML" type="file" accept=".csv,.xml,text/csv,application/xml,text/xml" className="mt-2 block max-w-full text-xs" onChange={async e => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 2_000_000) { toast.error("Preview files must be smaller than 2 MB. Larger files can use Import CSV."); return; }
          setSample(await file.text()); setPreview(null);
        }} /></label>
        <label className="block text-sm">Or paste a sample delivery<textarea aria-label="Sample payload" className="mt-1 block h-24 w-full rounded-md border bg-background p-2 font-mono text-xs" value={sample} onChange={e => setSample(e.target.value)} /></label>

        {s.transport === "webhook_push" && !sample && <p className="text-xs text-muted-foreground" role="note">This connection receives files; there is nothing to fetch. Upload or paste a sample file above to test and preview it.</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={s.transport !== "https_pull" && !sample} onClick={() => act("test", async () => { const r = await test({ data: { sourceId: s.id, ...(sample ? { sample } : {}) } }); setPreview(r); if (r.ok && !Object.keys(mapping).length) setMapping(r.suggested as Record<string, string>); if (!r.ok) toast.error(r.error); })}>{busy === "test" ? "Testing…" : "Test & preview"}</Button>
          {headers && <Button variant="outline" onClick={() => update({ mapping } as Partial<Source>, s.status === "active" ? "Mapping saved. The feed needs owner approval again." : "Mapping saved.")}>Save mapping</Button>}
          {(s.status === "draft" || s.status === "paused" || s.status === "error") && <Button onClick={() => update({ status: "pending_approval" }, "Sent to the owner for approval.")}>Submit for approval</Button>}
          {s.status === "pending_approval" && owner && <Button disabled={!LIVE_FEED_INGESTION_ENABLED} onClick={() => act("approve", async () => { const { error } = await supabase.rpc("approve_feed_source", { _source_id: s.id }); if (error) throw error; toast.success("Approved. The feed is now active."); })}>Approve and activate</Button>}
          {s.status === "pending_approval" && !owner && <span className="self-center text-xs text-muted-foreground">Waiting for an owner to approve</span>}
          {s.status === "active" && s.transport === "https_pull" && <Button disabled={!LIVE_FEED_INGESTION_ENABLED} variant="outline" onClick={() => act("run", async () => { const r = await run({ data: { sourceId: s.id } }); if (r.ok) toast.success(`Imported ${r.rows} vehicles (${r.errors} row problems).`); else toast.error(`${r.error}. ${r.diagnosis}`); })}>{busy === "run" ? "Running…" : "Run now"}</Button>}
          {s.status === "active" && <Button variant="ghost" onClick={() => update({ status: "paused" }, "Feed paused. Inventory stays as it is.")}>Pause</Button>}
        </div>
      </fieldset>

      {preview && !preview.ok && <p className="mt-3 text-sm" role="alert"><b className="text-destructive">{preview.error}</b><br />{preview.diagnosis}</p>}
      {preview?.ok && (
        <div className="mt-4 space-y-4">
          <p className="text-sm" role="status">Detected <b>{preview.format.toUpperCase()}</b>{preview.recordPath ? ` (records at “${preview.recordPath}”)` : ""}: {preview.totalRows} rows, {preview.valid} importable, {preview.errors.length} with problems, {preview.duplicates} duplicates.{preview.fromSample ? " Sample only. Nothing was fetched." : ""}</p>
          <p className="text-sm">If imported now: <b>{preview.diff.adds}</b> new, <b>{preview.diff.priceChanges}</b> price changes, <b>{preview.diff.statusChanges}</b> availability changes, <b>{preview.diff.conflicts}</b> identity conflicts, <b>{preview.diff.same}</b> without price/availability changes{s.import_mode === "snapshot" ? `, ${preview.diff.notInFeed} absent from this file` : ""}. Missing vehicles are never deleted or marked sold automatically.</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {FIELDS.map(f => (
              <label key={f.key} className="text-xs">{f.label}{(f.key === "vin" || f.key === "stock_number") && " *"}
                <select aria-label={`Map ${f.label}`} className="mt-1 block h-8 w-full rounded-md border bg-background px-2" value={mapping[f.key] ?? ""} onChange={e => setMapping(m => { const n = { ...m }; if (e.target.value) n[f.key] = e.target.value; else delete n[f.key]; return n; })}>
                  <option value="">Not mapped</option>{preview.headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select></label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Photos aren't imported from feeds yet. Upload them on each vehicle.</p>
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr>{preview.headers.slice(0, 10).map(h => <th key={h} className="border-b p-1 text-left">{h}</th>)}</tr></thead><tbody>{preview.sample.slice(0, 5).map((r, i) => <tr key={i}>{r.slice(0, 10).map((c, j) => <td key={j} className="max-w-40 truncate border-b p-1">{c}</td>)}</tr>)}</tbody></table></div>
          {preview.errors.length > 0 && <ul className="max-h-32 overflow-y-auto text-xs text-destructive">{preview.errors.slice(0, 20).map((e, i) => <li key={i}>Row {e.row}: {e.field}: {e.message}</li>)}</ul>}
        </div>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="mb-2 text-sm font-semibold">Run history</h4>
          {runs.length === 0 ? <p className="text-xs text-muted-foreground">No runs yet.</p> : (
            <table className="w-full text-xs"><thead className="text-left"><tr><th className="py-1">When</th><th>Type</th><th>Result</th><th>Rows</th></tr></thead><tbody>
              {runs.map(r => <tr key={r.id} className="border-t align-top"><td className="py-1">{new Date(r.started_at).toLocaleString()}</td><td>{r.trigger}</td><td>{r.status}{r.error && <span className="block text-destructive">{r.error}</span>}{r.diagnosis && <span className="block text-muted-foreground">{r.diagnosis}</span>}</td><td>{r.valid_rows ?? "—"}/{r.total_rows ?? "—"}</td></tr>)}
            </tbody></table>
          )}
        </div>
        <FeedAssistant dealershipId={dealershipId} provider={s.provider as ProviderId} headers={headers} sample={preview?.ok ? preview.sample : undefined} error={(preview && !preview.ok ? preview.error : undefined) ?? lastFailure?.error ?? undefined} onMapping={headers ? (m) => { setMapping(m); toast.success("Suggested mapping applied. Review it, then save."); } : undefined} />
      </div>
    </article>
  );
}
