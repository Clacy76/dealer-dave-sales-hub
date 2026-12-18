import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { IMPORT_FIELDS } from "@/lib/inventory/csv";
import { parseFeed, autoMapFeed, mappingToNames } from "@/lib/feeds/parse";
import { sftpConfigSchema, fileMatches, type SftpConfig } from "@/lib/feeds/sftp";
import { saveFeedSecret, runFeedNow } from "@/lib/feeds/feeds.functions";
import { LIVE_FEED_INGESTION_ENABLED } from "@/lib/release-gates";
import { testSftpConnection } from "@/lib/feeds/sftp-preview.functions";
import type { ProviderId } from "@/lib/feeds/providers";

const EMPTY: SftpConfig = { host: "", port: 22, username: "", remote_dir: "/", file_pattern: "*.csv", match_keyword: "" };
const SCHEDULES = [[60, "Every hour"], [360, "Every 6 hours"], [720, "Every 12 hours"], [1440, "Once a day"]] as const;

type Props = {
  dealershipId: string;
  sourceId?: string;
  /** Inventory source label saved on the feed row (vAuto, DealerSync/custom, etc.). */
  provider?: ProviderId;
  /** Presentation only: approve_feed_source re-checks ownership or administrator + two-step verification. */
  canApprove?: boolean;
  onChanged?: () => void;
};

export function SftpFeedSetup({ dealershipId, sourceId, provider = "custom", canApprove = false, onChanged }: Props) {
  const qc = useQueryClient();
  const saveSecret = useServerFn(saveFeedSecret);
  const testConnection = useServerFn(testSftpConnection);
  const runImport = useServerFn(runFeedNow);
  const [confirmImport, setConfirmImport] = useState(false);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const importNow = useMutation({
    mutationFn: (input: Parameters<typeof runImport>[0]) => runImport(input),
    onSuccess: result => {
      const message = !result.ok ? result.error : result.skipped ? result.reason : `Imported ${result.rows} valid rows with ${result.errors} row errors. Review import history for conflicts.`;
      setImportMessage(message);
      if (result.ok && !result.skipped) toast.success(message);
      else if (result.ok) toast.message(message);
      else toast.error(message);
      setConfirmImport(false);
      for (const queryKey of [["sftp-feed", dealershipId], ["feed-sources", dealershipId], ["feed-runs"], ["inventory"], ["vehicles"], ["inventory-imports"], ["inventory-conflicts"]]) {
        void qc.invalidateQueries({ queryKey });
      }
      onChanged?.();
    },
    onError: error => { setImportMessage(error.message); toast.error(error.message); setConfirmImport(false); },
  });
  const { data: existing } = useQuery({
    queryKey: ["sftp-feed", dealershipId, sourceId ?? "default"],
    queryFn: async () => {
      let query = supabase.from("feed_sources").select("*").eq("dealership_id", dealershipId).eq("transport", "sftp");
      if (sourceId) query = query.eq("id", sourceId);
      const { data, error } = await query.order("created_at").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [tab, setTab] = useState("connection");
  const [name, setName] = useState("");
  const [cfg, setCfg] = useState<SftpConfig>(EMPTY);
  const [password, setPassword] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [headers, setHeaders] = useState<string[]>([]);
  const [rowCount, setRowCount] = useState<number | null>(null);
  const [mode, setMode] = useState<"upsert" | "snapshot">("upsert");
  const [schedule, setSchedule] = useState(1440);
  const [testName, setTestName] = useState("");
  const [busy, setBusy] = useState(false);
  const [relayKey, setRelayKey] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState("");
  const [offeredKey, setOfferedKey] = useState<{ hex: string; label: string } | null>(null);
  const [filePickMode, setFilePickMode] = useState<"latest" | "keyword">("latest");
  const [transformed, setTransformed] = useState<Extract<Awaited<ReturnType<typeof testSftpConnection>>, { ok: true }> | null>(null);
  const savedCfg = { ...EMPTY, ...(existing?.sftp_config as Partial<SftpConfig> | undefined) };
  const connectionChanged = Boolean(password) || (Object.keys(EMPTY) as (keyof SftpConfig)[]).some(key => cfg[key] !== savedCfg[key]);
  const hasVinOrStock = Boolean(mapping["vin"] || mapping["stock_number"]);
  const savedMapping = (existing?.mapping ?? {}) as Record<string, string>;
  const unsavedImportSettings = connectionChanged || mode !== existing?.import_mode || Object.keys({ ...mapping, ...savedMapping }).some(key => (mapping[key] ?? "") !== (savedMapping[key] ?? ""));
  const importBlocked = !existing ? "Save the configuration and mapping first."
    : unsavedImportSettings ? "Save your changed connection, mapping and processing settings before importing."
    : !savedMapping["vin"] && !savedMapping["stock_number"] ? "Save a VIN or stock-number mapping before importing."
    : !LIVE_FEED_INGESTION_ENABLED ? "Manual and daily imports are paused pending security and owner review. Test fetch remains read-only."
    : existing.status !== "active" ? "An owner or two-step-verified platform administrator must approve and activate this feed before manual or daily imports can run."
    : "";
  const steps = [
    { id: "connection", label: "1. Connection", done: Boolean(existing?.id && existing.has_credential) },
    { id: "test", label: "2. Test fetch", done: Boolean(testMessage.startsWith("Connected") || existing?.last_success_at) },
    { id: "mappings", label: "3. Map columns", done: hasVinOrStock },
    { id: "file", label: "4. Relay key", done: Boolean(existing?.has_webhook_secret) },
  ] as const;

  async function testRemote() {
    if (testing || busy) return;
    if (!existing) {
      const msg = "Save this dealership's SFTP configuration before testing.";
      setTestMessage(msg); toast.message(msg); return;
    }
    if (connectionChanged) {
      const msg = "Save your changed connection details or password before testing. The test uses only the saved connection.";
      setTestMessage(msg); toast.message(msg); return;
    }
    setTesting(true);
    setTestMessage("Connecting to SFTP and fetching the newest matching file…");
    setRowCount(null);
    setTransformed(null);
    setOfferedKey(null);
    const toastId = toast.loading("Connecting & fetching SFTP file…");
    try {
      const result = await testConnection({ data: { sourceId: existing.id, dealershipId, ...(Object.keys(mapping).length ? { mapping } : {}) } });
      if (!result.ok) {
        if ("hostKey" in result && result.hostKey) setOfferedKey({ hex: result.hostKey, label: result.hostKeyLabel });
        setTestMessage(result.error);
        toast.error(result.error, { id: toastId });
        return;
      }
      setHeaders(result.headers); setRowCount(result.totalRows); setTestName(result.fileName);
      setTransformed(result);
      if (!Object.keys(mapping).length) setMapping(result.suggested);
      const okMsg = `Connected. Fetched ${result.fileName} (${result.bytes.toLocaleString()} bytes), last modified ${new Date(result.modifiedAt).toLocaleString()}. No inventory was imported.`;
      setTestMessage(okMsg);
      toast.success(`Fetched ${result.fileName}`, { id: toastId });
    } catch (e) {
      const raw = e instanceof Error ? e.message : "";
      const msg = /native WebSocket not found|SFTP_PREVIEW|SERVICE_ROLE/i.test(raw)
        ? raw
        : raw || "Connection test could not run. Check your dealership access and try again.";
      setTestMessage(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setTesting(false);
    }
  }

  if (existing && loadedId !== existing.id) {
    const nextCfg = { ...EMPTY, ...(existing.sftp_config as Partial<SftpConfig>) };
    setLoadedId(existing.id); setName(existing.name);
    setCfg(nextCfg);
    setFilePickMode(nextCfg.match_keyword.trim() ? "keyword" : "latest");
    setMapping((existing.mapping ?? {}) as Record<string, string>);
    setMode(existing.import_mode as "upsert" | "snapshot"); setSchedule(existing.schedule_minutes);
  }
  const set = <K extends keyof SftpConfig>(k: K, v: SftpConfig[K]) => setCfg(c => ({ ...c, [k]: v }));

  /** Saves only the server fingerprint onto the already-saved connection, then the test can send the password. */
  async function trustServer() {
    if (!existing || !offeredKey || busy) return;
    setBusy(true);
    try {
      const next = { ...(existing.sftp_config as Record<string, unknown>), host_key_sha256: offeredKey.hex };
      const { error } = await supabase.from("feed_sources").update({ sftp_config: next }).eq("id", existing.id).eq("dealership_id", dealershipId);
      if (error) throw error;
      setCfg(c => ({ ...c, host_key_sha256: offeredKey.hex }));
      setOfferedKey(null);
      setTestMessage("Server trusted. Run Test connection & fetch again.");
      toast.success("Server trusted for this dealership.");
      await qc.invalidateQueries({ queryKey: ["sftp-feed", dealershipId] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save the server fingerprint"); }
    finally { setBusy(false); }
  }

  async function onSample(file: File) {
    try {
      const parsed = parseFeed(await file.text(), "auto", file.type);
      setHeaders(parsed.headers); setRowCount(parsed.rows.length); setTestName(file.name);
      if (!Object.keys(mapping).length) setMapping(mappingToNames(autoMapFeed(parsed.headers), parsed.headers) as Record<string, string>);
      toast.success(`Read ${parsed.rows.length} rows and ${parsed.headers.length} columns. Check Mappings.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not read that file"); }
  }

  async function save() {
    const toSave = { ...cfg, match_keyword: filePickMode === "keyword" ? cfg.match_keyword.trim() : "" };
    // A trusted fingerprint belongs to one server; a different host or port must be confirmed again.
    if (cfg.host.trim() !== savedCfg.host || Number(cfg.port) !== savedCfg.port) delete toSave.host_key_sha256;
    const parsed = sftpConfigSchema.safeParse(toSave);
    if (!name.trim()) { toast.error("Add a configuration name."); return; }
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the connection details."); return; }
    if (filePickMode === "keyword" && !parsed.data.match_keyword) { toast.error("Add a file name keyword, or switch back to newest matching file."); return; }
    setBusy(true);
    try {
      setCfg(parsed.data);
      const row = { name: name.trim(), transport: "sftp", format: "csv", sftp_config: parsed.data, mapping, import_mode: mode, schedule_minutes: schedule, provider };
      let id = existing?.id;
      if (id) {
        const { error } = await supabase.from("feed_sources").update(row).eq("id", id).eq("dealership_id", dealershipId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("feed_sources").insert({ ...row, dealership_id: dealershipId, status: "draft" }).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      if (password) { await saveSecret({ data: { sourceId: id, credential: password } }); setPassword(""); }
      toast.success("SFTP configuration saved as a draft.");
      void qc.invalidateQueries({ queryKey: ["sftp-feed", dealershipId] });
      void qc.invalidateQueries({ queryKey: ["feed-sources", dealershipId] });
      onChanged?.();
      setTab("test");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Save failed"); }
    finally { setBusy(false); }
  }

  async function submitForApproval() {
    if (!existing || approvalBusy) return;
    setApprovalBusy(true);
    try {
      const { error } = await supabase.from("feed_sources").update({ status: "pending_approval" }).eq("id", existing.id).eq("dealership_id", dealershipId);
      if (error) throw error;
      toast.success("Sent for owner or platform-administrator approval.");
      void qc.invalidateQueries({ queryKey: ["sftp-feed", dealershipId] });
      void qc.invalidateQueries({ queryKey: ["feed-sources", dealershipId] });
      onChanged?.();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not submit the feed for approval"); }
    finally { setApprovalBusy(false); }
  }

  async function approveFeed() {
    if (!existing || !canApprove || approvalBusy) return;
    setApprovalBusy(true);
    try {
      const { error } = await supabase.rpc("approve_feed_source", { _source_id: existing.id });
      if (error) throw error;
      toast.success("Approved. The SFTP feed is now active.");
      void qc.invalidateQueries({ queryKey: ["sftp-feed", dealershipId] });
      void qc.invalidateQueries({ queryKey: ["feed-sources", dealershipId] });
      onChanged?.();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not approve the feed"); }
    finally { setApprovalBusy(false); }
  }

  const field = (label: string, el: React.ReactNode) => <label className="grid gap-1 text-sm font-medium">{label}{el}</label>;

  return (
    <section className="rounded-lg border bg-card p-5" aria-label="SFTP inventory feed">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Connect SFTP import</h2>
          <p className="text-sm text-muted-foreground">For this dealership only. Save host/IP, port 22, username and password here (password stays in backend secrets). Test fetch connects from the app's server, read-only — never from the browser.</p>
        </div>
        <Badge variant="outline">{existing ? (existing.status === "draft" ? "Draft" : existing.status) : "Not set up"}</Badge>
      </div>
      <ol className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="SFTP setup progress">
        {steps.map(step => (
          <li key={step.id}>
            <button
              type="button"
              className={`w-full rounded-md border px-3 py-2 text-left text-xs ${tab === step.id ? "border-primary bg-primary/5" : "bg-background"} ${step.done ? "text-foreground" : "text-muted-foreground"}`}
              onClick={() => setTab(step.id)}
            >
              <span className="font-medium">{step.label}</span>
              <span className="mt-0.5 block">{step.done ? "Done" : "Next"}</span>
            </button>
          </li>
        ))}
      </ol>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6">
          {["Connection", "Test", "Mappings", "Processing", "Schedule", "File"].map(t => <TabsTrigger key={t} value={t.toLowerCase()}>{t}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="connection" className="mt-4 grid gap-4">
          <p className="rounded-md bg-muted p-3 text-sm">Enter host, login, folder and filename rules for this rooftop. Save, then test on the next step.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {field("Configuration Name", <Input value={name} onChange={e => setName(e.target.value)} placeholder="Dealersync" />)}
            {field("Connection Type", <Input value="SFTP" disabled />)}
            {field("Host URL", <Input value={cfg.host} onChange={e => set("host", e.target.value)} placeholder="sftp.example.com" />)}
            {field("Port", <Input type="number" value={cfg.port} onChange={e => set("port", Number(e.target.value))} />)}
            {field("Username", <Input value={cfg.username} onChange={e => set("username", e.target.value)} autoComplete="off" />)}
            {field("Password", <Input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" placeholder={existing?.has_credential ? "Leave blank to keep existing password" : "Password"} />)}
            {field("Remote Directory", <Input value={cfg.remote_dir} onChange={e => set("remote_dir", e.target.value)} placeholder="/public_html/data" />)}
            {field("File Pattern", <Input value={cfg.file_pattern} onChange={e => set("file_pattern", e.target.value)} placeholder="*.csv" />)}
          </div>
          <div className="rounded-md border border-primary/30 bg-primary/5 p-4">
            <h3 className="font-semibold">Which file to use</h3>
            <p className="mb-3 text-xs text-muted-foreground">Default is the newest file that matches the pattern. If the folder has files for several rooftops, choose the keyword option (for example <code>sherman</code>).</p>
            <div className="grid gap-2 text-sm">
              <label className="flex gap-2 rounded-md border bg-background p-3">
                <input type="radio" name="sftp-file-pick" checked={filePickMode === "latest"} onChange={() => { setFilePickMode("latest"); set("match_keyword", ""); }} />
                <span><b>Newest matching file</b><br /><span className="text-muted-foreground">Uses the latest {cfg.file_pattern || "*.csv"} in the folder. Recommended when this rooftop gets one inventory drop.</span></span>
              </label>
              <label className="flex gap-2 rounded-md border bg-background p-3">
                <input type="radio" name="sftp-file-pick" checked={filePickMode === "keyword"} onChange={() => setFilePickMode("keyword")} />
                <span className="min-w-0 flex-1"><b>Newest file whose name contains</b><br /><span className="text-muted-foreground">Filter matching files by keyword, then take the newest of those.</span>
                  {filePickMode === "keyword" && (
                    <span className="mt-2 block">{field("File Match Keyword", <Input value={cfg.match_keyword} onChange={e => set("match_keyword", e.target.value)} placeholder="sherman" />)}</span>
                  )}
                </span>
              </label>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="test" className="mt-4 grid gap-3 text-sm">
          <Button className="justify-self-start" disabled={busy || testing} onClick={() => void testRemote()}>{testing ? "Connecting & fetching…" : "Test connection & fetch"}</Button>
          {!existing && <p className="text-muted-foreground">Save this dealership's configuration before testing.</p>}
          <p className="text-muted-foreground">Uses the saved password from backend secrets and connects to the saved host and port over SFTP, read-only. Fetches the {cfg.match_keyword.trim() ? <>newest file containing “{cfg.match_keyword.trim()}”</> : "newest matching file"} and previews it with the same mapping as Upload CSV. Nothing is imported.</p>
          {savedCfg.host_key_sha256 && <p className="text-xs text-muted-foreground">Trusted server fingerprint saved. Changing the host or port asks you to confirm the server again.</p>}
          {testing && <p role="status" className="rounded-md border border-primary/30 bg-primary/5 p-3">Connecting to SFTP and fetching the newest matching file for this dealership…</p>}
          {testMessage && !testing && (
            <p
              role="status"
              className={`break-words rounded-md border p-3 ${testMessage.startsWith("Connected") ? "border-primary/30 bg-primary/5" : "border-destructive/40 text-destructive"}`}
            >
              {testMessage}
            </p>
          )}
          {offeredKey && !testing && (
            <div className="grid gap-2 rounded-md border border-primary/40 bg-primary/5 p-3" aria-label="Confirm SFTP server">
              <p className="font-semibold">Confirm this is your server</p>
              <p>The server at {savedCfg.host}:{savedCfg.port} identified itself with this fingerprint. Your password has not been sent.</p>
              <code className="break-all rounded bg-background p-2 text-xs">{offeredKey.label}</code>
              <p className="text-xs text-muted-foreground">Compare it with the fingerprint your SFTP program shows for this server. If it matches, trust it; the app then refuses any server that presents a different one.</p>
              <Button className="justify-self-start" disabled={busy} onClick={() => void trustServer()}>Trust this server</Button>
            </div>
          )}
          <details><summary>Optional sample file review</summary>
          {field("Sample file (CSV, XML or JSON)", <Input type="file" accept=".csv,.xml,.json,.txt" onChange={e => { const f = e.target.files?.[0]; if (f) void onSample(f); }} />)}
          </details>
          {rowCount !== null && <p>Read <b>{rowCount}</b> vehicles and <b>{headers.length}</b> columns from <b>{testName}</b>. {fileMatches(testName, cfg) ? "This file name matches your pattern and keyword." : "Warning: this file name does not match your pattern or keyword."}</p>}
        </TabsContent>

        <TabsContent value="mappings" className="mt-4">
          <p className="mb-3 text-sm text-muted-foreground">Same column mapping as <b>Upload CSV</b> — this SFTP inventory file uses the same headers and auto-map rules. Map VIN or stock, then save.</p>
          {existing && <Button variant="outline" className="mb-3" disabled={busy || testing} onClick={() => void testRemote()}>{testing ? "Fetching & transforming…" : "Fetch & preview mapping"}</Button>}
          {!headers.length && !Object.keys(mapping).length ? <p className="text-sm text-muted-foreground">Run Test connection & fetch on the Test tab first (or upload a sample CSV). Auto-map will fill the same way as CSV import.</p> : (
            <div className="grid gap-2 md:grid-cols-2">
              {IMPORT_FIELDS.map(f => (
                <label key={f.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 text-sm">
                  <span className="min-w-0 truncate">{f.label}</span>
                  <select className="h-9 rounded-md border bg-background px-2" value={mapping[f.key] ?? ""} onChange={e => setMapping(m => { const n = { ...m }; if (e.target.value) n[f.key] = e.target.value; else delete n[f.key]; return n; })}>
                    <option value="">— Not mapped —</option>
                    {[...new Set([...headers, ...[mapping[f.key]].filter((h): h is string => Boolean(h))])].map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="processing" className="mt-4 grid gap-2 text-sm">
          {([["upsert", "Add and update only", "New cars are added and existing cars updated. Nothing is removed."], ["snapshot", "Full inventory file", "Also flags cars missing from the file for review. Cars are never deleted or marked sold automatically."]] as const).map(([v, l, d]) => (
            <label key={v} className="flex gap-2 rounded-md border p-3"><input type="radio" checked={mode === v} onChange={() => setMode(v)} /><span><b>{l}</b><br /><span className="text-muted-foreground">{d}</span></span></label>
          ))}
          <p className="text-muted-foreground">Every import keeps manual edits and matches cars by VIN, then stock number.</p>
        </TabsContent>

        <TabsContent value="schedule" className="mt-4 grid gap-2 text-sm">
          {field("How often to check for a new file", <select className="h-9 rounded-md border bg-background px-2" value={schedule} onChange={e => setSchedule(Number(e.target.value))}>{SCHEDULES.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select>)}
          <p className="text-muted-foreground">Automatic runs stay off while this feed is a draft and live imports are safety-paused. After owner approval and release, {schedule >= 1440 ? "the daily run checks at 6:30 AM Central" : "checks follow the selected interval"} and imports only a fresh, changed file.</p>
        </TabsContent>

        <TabsContent value="file" className="mt-4 grid gap-3 text-sm">
          <p><b>Folder:</b> {cfg.remote_dir || "—"}</p>
          <p><b>File pick:</b> {filePickMode === "keyword" && cfg.match_keyword.trim() ? <>newest {cfg.file_pattern || "*"} containing “{cfg.match_keyword.trim()}”</> : <>newest {cfg.file_pattern || "*"}</>}</p>
          <p><b>Last file received:</b> {existing?.last_success_at ? new Date(existing.last_success_at).toLocaleString() : "None yet"}</p>
          {existing?.last_error && <p className="text-destructive"><b>Last error:</b> {existing.last_error}</p>}
          {existing && (
            <div className="grid gap-2 rounded-md border p-3">
              <h3 className="font-semibold">Optional external SFTP relay</h3>
              <p className="text-muted-foreground">The direct scheduled pull uses this saved connection. A separate relay on your own server remains an optional fallback and posts only to this dealership’s feed. Every automatic import stays platform-gated until owner approval and release.</p>
              <p><b>Feed id:</b> <code className="break-all">{existing.id}</code></p>
              {relayKey ? <p className="break-all rounded bg-muted p-2"><b>Signing key (shown once, copy it now):</b> <code>{relayKey}</code></p> : (
                <Button variant="outline" disabled={busy} onClick={() => { setBusy(true); void saveSecret({ data: { sourceId: existing.id, rotateWebhookSecret: true } }).then(r => { setRelayKey(r.webhookSecret); toast.success(existing.has_webhook_secret ? "New key created. The old key no longer works." : "Relay key created."); }).catch(e => toast.error(e instanceof Error ? e.message : "Could not create key")).finally(() => setBusy(false)); }}>
                  {existing.has_webhook_secret ? "Replace relay signing key" : "Create relay signing key"}
                </Button>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
      <div className="mt-4 grid gap-3 rounded-md border p-4" aria-label="SFTP import controls">
        <h3 className="font-semibold">Import inventory</h3>
        <p className="text-sm text-muted-foreground">Import now uses the saved connection and mapping. Daily sync stays available separately in Schedule. Both skip unchanged, stale or future-dated files.</p>
        <div className="flex flex-wrap items-center gap-2">
          {existing && ["draft", "paused", "error"].includes(existing.status) && <Button variant="outline" disabled={unsavedImportSettings || approvalBusy || busy || importNow.isPending} onClick={() => void submitForApproval()}>{approvalBusy ? "Working…" : "Submit for approval"}</Button>}
          {existing?.status === "pending_approval" && canApprove && <Button disabled={!LIVE_FEED_INGESTION_ENABLED || unsavedImportSettings || approvalBusy || busy || importNow.isPending} onClick={() => void approveFeed()}>{approvalBusy ? "Approving…" : "Approve and activate"}</Button>}
          <Button disabled={Boolean(importBlocked) || busy || testing || approvalBusy || importNow.isPending} onClick={() => setConfirmImport(true)}>{importNow.isPending ? "Importing…" : "Import now"}</Button>
        </div>
        {existing?.status === "pending_approval" && !canApprove && <p className="text-sm text-muted-foreground">Waiting for an owner or two-step-verified platform administrator to approve.</p>}
        {importBlocked && <p className="text-sm text-muted-foreground">{importBlocked}</p>}
        {confirmImport && !importBlocked && <div className="grid gap-2 text-sm">
          <p>Import the newest matching file into this dealership? {mode === "upsert" ? "New cars will be added and matching cars updated. Nothing will be removed." : "New cars will be added, matching cars updated, and missing cars may be flagged for review. Nothing will be deleted."}</p>
          <div className="flex gap-2"><Button disabled={importNow.isPending} onClick={() => { if (existing && !importBlocked) importNow.mutate({ data: { sourceId: existing.id, dealershipId } }); }}>Confirm import</Button><Button variant="outline" disabled={importNow.isPending} onClick={() => setConfirmImport(false)}>Cancel</Button></div>
        </div>}
        {importMessage && <p className="text-sm" role="status">{importMessage}</p>}
      </div>
      {transformed && <div className="mt-4 space-y-2 border-t pt-4" aria-label="Transformed inventory preview">
        <h3 className="font-semibold">Transformed inventory preview</h3>
        <p className="text-sm" role="status">{transformed.totalRows} rows · {transformed.valid} valid · {transformed.errorCount} field errors · {transformed.duplicates} duplicates. Preview only; no inventory was imported.</p>
        {transformed.missing?.length > 0 && <p className="text-sm text-destructive">Required mapping: {transformed.missing.join(", ")}</p>}
        {!!transformed.transformedSample?.length && <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{["VIN", "Stock", "Year", "Make", "Model", "Price"].map(label => <th key={label} className="border-b p-2">{label}</th>)}</tr></thead><tbody>{transformed.transformedSample.map(row => <tr key={row.row_number}>{[row.data.vin, row.data.stock_number, row.data.year, row.data.make, row.data.model, row.data.price].map((value, index) => <td key={index} className="border-b p-2">{value ?? "—"}</td>)}</tr>)}</tbody></table></div>}
        {!!transformed.errors?.length && <ul className="text-xs text-destructive">{transformed.errors.slice(0, 10).map((error, index) => <li key={index}>Row {error.row}: {error.field} · {error.message}</li>)}</ul>}
        <p className="text-xs text-muted-foreground">After changing a mapping, use Fetch & preview mapping to refresh these results. Save configuration to retain the mapping.</p>
      </div>}
      <div className="mt-4 flex justify-end"><Button onClick={() => void save()} disabled={busy || approvalBusy || importNow.isPending}>{busy ? "Saving…" : "Save configuration"}</Button></div>
    </section>
  );
}
