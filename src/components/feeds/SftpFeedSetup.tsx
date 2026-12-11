import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { saveFeedSecret } from "@/lib/feeds/feeds.functions";
import { testSftpConnection } from "@/lib/feeds/sftp-preview.functions";

const EMPTY: SftpConfig = { host: "", port: 22, username: "", remote_dir: "/", file_pattern: "*.csv", match_keyword: "" };
const SCHEDULES = [[60, "Every hour"], [360, "Every 6 hours"], [720, "Every 12 hours"], [1440, "Once a day"]] as const;

export function SftpFeedSetup({ dealershipId }: { dealershipId: string }) {
  const qc = useQueryClient();
  const saveSecret = useServerFn(saveFeedSecret);
  const testConnection = useServerFn(testSftpConnection);
  const { data: existing } = useQuery({
    queryKey: ["sftp-feed", dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase.from("feed_sources").select("*").eq("dealership_id", dealershipId).eq("transport", "sftp").order("created_at").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [loadedId, setLoadedId] = useState<string | null>(null);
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
  const [transformed, setTransformed] = useState<Extract<Awaited<ReturnType<typeof testSftpConnection>>, { ok: true }> | null>(null);
  const savedCfg = { ...EMPTY, ...(existing?.sftp_config as Partial<SftpConfig> | undefined) };
  const connectionChanged = Boolean(password) || (Object.keys(EMPTY) as (keyof SftpConfig)[]).some(key => cfg[key] !== savedCfg[key]);

  async function testRemote() {
    if (!existing || testing || busy || connectionChanged) return;
    setTesting(true); setTestMessage(""); setRowCount(null); setTransformed(null);
    try {
      const result = await testConnection({ data: { sourceId: existing.id, dealershipId, ...(Object.keys(mapping).length ? { mapping } : {}) } });
      if (!result.ok) { setTestMessage(result.error); return; }
      setHeaders(result.headers); setRowCount(result.totalRows); setTestName(result.fileName);
      setTransformed(result);
      if (!Object.keys(mapping).length) setMapping(result.suggested);
      setTestMessage(`Connected. Fetched ${result.fileName} (${result.bytes.toLocaleString()} bytes), last modified ${new Date(result.modifiedAt).toLocaleString()}. No inventory was imported.`);
    } catch { setTestMessage("Connection test could not run. Check your dealership access and try again."); }
    finally { setTesting(false); }
  }

  if (existing && loadedId !== existing.id) {
    setLoadedId(existing.id); setName(existing.name);
    setCfg({ ...EMPTY, ...(existing.sftp_config as Partial<SftpConfig>) });
    setMapping((existing.mapping ?? {}) as Record<string, string>);
    setMode(existing.import_mode as "upsert" | "snapshot"); setSchedule(existing.schedule_minutes);
  }
  const set = <K extends keyof SftpConfig>(k: K, v: SftpConfig[K]) => setCfg(c => ({ ...c, [k]: v }));

  async function onSample(file: File) {
    try {
      const parsed = parseFeed(await file.text(), "auto", file.type);
      setHeaders(parsed.headers); setRowCount(parsed.rows.length); setTestName(file.name);
      if (!Object.keys(mapping).length) setMapping(mappingToNames(autoMapFeed(parsed.headers), parsed.headers) as Record<string, string>);
      toast.success(`Read ${parsed.rows.length} rows and ${parsed.headers.length} columns. Check Mappings.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not read that file"); }
  }

  async function save() {
    const parsed = sftpConfigSchema.safeParse(cfg);
    if (!name.trim()) { toast.error("Add a configuration name."); return; }
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the connection details."); return; }
    setBusy(true);
    try {
      const row = { name: name.trim(), transport: "sftp", format: "csv", sftp_config: parsed.data, mapping, import_mode: mode, schedule_minutes: schedule };
      let id = existing?.id;
      if (id) {
        const { error } = await supabase.from("feed_sources").update(row).eq("id", id).eq("dealership_id", dealershipId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("feed_sources").insert({ ...row, dealership_id: dealershipId, provider: "custom", status: "draft" }).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      if (password) { await saveSecret({ data: { sourceId: id, credential: password } }); setPassword(""); }
      toast.success("SFTP configuration saved as a draft.");
      void qc.invalidateQueries({ queryKey: ["sftp-feed", dealershipId] });
      void qc.invalidateQueries({ queryKey: ["feed-sources", dealershipId] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Save failed"); }
    finally { setBusy(false); }
  }

  const field = (label: string, el: React.ReactNode) => <label className="grid gap-1 text-sm font-medium">{label}{el}</label>;

  return (
    <section className="rounded-lg border bg-card p-5" aria-label="SFTP inventory feed">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">SFTP inventory feed</h2>
        <Badge variant="outline">{existing ? (existing.status === "draft" ? "Draft" : existing.status) : "Not set up"}</Badge>
      </div>
      <Tabs defaultValue="connection">
        <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6">
          {["Connection", "Test", "Mappings", "Processing", "Schedule", "File"].map(t => <TabsTrigger key={t} value={t.toLowerCase()}>{t}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="connection" className="mt-4 grid gap-4">
          <p className="rounded-md bg-muted p-3 text-sm">Save the connection details, then use Test connection & fetch on the Test tab.</p>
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
            <h3 className="font-semibold">Smart File Matching</h3>
            <p className="mb-2 text-xs text-muted-foreground">Set a keyword to find the file even when its name changes daily. The newest matching file is used.</p>
            {field("File Match Keyword", <Input value={cfg.match_keyword} onChange={e => set("match_keyword", e.target.value)} />)}
          </div>
        </TabsContent>

        <TabsContent value="test" className="mt-4 grid gap-3 text-sm">
          <Button className="justify-self-start" disabled={!existing || busy || testing || connectionChanged} onClick={() => void testRemote()}>{testing ? "Connecting & fetching…" : "Test connection & fetch"}</Button>
          {!existing && <p className="text-muted-foreground">Save this dealership's configuration before testing.</p>}
          {existing && connectionChanged && <p role="status">Save your changed connection details or password before testing. The test uses only the saved connection.</p>}
          <p className="text-muted-foreground">Uses the saved connection, password, folder and filename rules. Read-only preview; no inventory changes or automatic imports.</p>
          {testMessage && <p role="status" className="break-words">{testMessage}</p>}
          <details><summary>Optional sample file review</summary>
          {field("Sample file (CSV, XML or JSON)", <Input type="file" accept=".csv,.xml,.json,.txt" onChange={e => { const f = e.target.files?.[0]; if (f) void onSample(f); }} />)}
          </details>
          {rowCount !== null && <p>Read <b>{rowCount}</b> vehicles and <b>{headers.length}</b> columns from <b>{testName}</b>. {fileMatches(testName, cfg) ? "This file name matches your pattern and keyword." : "Warning: this file name does not match your pattern or keyword."}</p>}
        </TabsContent>

        <TabsContent value="mappings" className="mt-4">
          {existing && <Button variant="outline" className="mb-3" disabled={busy || testing || connectionChanged} onClick={() => void testRemote()}>{testing ? "Fetching & transforming…" : "Fetch & preview mapping"}</Button>}
          {existing && connectionChanged && <p role="status" className="mb-3 text-sm">Save your changed connection details or password before fetching a mapping preview.</p>}
          {!headers.length && !Object.keys(mapping).length ? <p className="text-sm text-muted-foreground">Run Test connection & fetch on the Test tab first.</p> : (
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
          <p className="text-muted-foreground">Automatic runs stay off until the owner approves this feed and live feed imports are switched on.</p>
        </TabsContent>

        <TabsContent value="file" className="mt-4 grid gap-1 text-sm">
          <p><b>Folder:</b> {cfg.remote_dir || "—"}</p>
          <p><b>Pattern:</b> {cfg.file_pattern || "*"}{cfg.match_keyword && <> containing “{cfg.match_keyword}”</>}</p>
          <p><b>Last file received:</b> {existing?.last_success_at ? new Date(existing.last_success_at).toLocaleString() : "None yet"}</p>
          {existing?.last_error && <p className="text-destructive"><b>Last error:</b> {existing.last_error}</p>}
          {existing && (
            <div className="mt-3 grid gap-2 rounded-md border p-3">
              <h3 className="font-semibold">External SFTP relay</h3>
              <p className="text-muted-foreground">The relay runs on your own server, picks up the newest matching file and sends it to this dealership's feed only. Files are accepted only after owner approval, with "Full inventory file" processing, while live imports are switched on.</p>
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
      {transformed && <div className="mt-4 space-y-2 border-t pt-4" aria-label="Transformed inventory preview">
        <h3 className="font-semibold">Transformed inventory preview</h3>
        <p className="text-sm" role="status">{transformed.totalRows} rows · {transformed.valid} valid · {transformed.errorCount} field errors · {transformed.duplicates} duplicates. Preview only; no inventory was imported.</p>
        {transformed.missing?.length > 0 && <p className="text-sm text-destructive">Required mapping: {transformed.missing.join(", ")}</p>}
        {!!transformed.transformedSample?.length && <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{["VIN", "Stock", "Year", "Make", "Model", "Price"].map(label => <th key={label} className="border-b p-2">{label}</th>)}</tr></thead><tbody>{transformed.transformedSample.map(row => <tr key={row.row_number}>{[row.data.vin, row.data.stock_number, row.data.year, row.data.make, row.data.model, row.data.price].map((value, index) => <td key={index} className="border-b p-2">{value ?? "—"}</td>)}</tr>)}</tbody></table></div>}
        {!!transformed.errors?.length && <ul className="text-xs text-destructive">{transformed.errors.slice(0, 10).map((error, index) => <li key={index}>Row {error.row}: {error.field} · {error.message}</li>)}</ul>}
        <p className="text-xs text-muted-foreground">After changing a mapping, use Fetch & preview mapping to refresh these results. Save configuration to retain the mapping.</p>
      </div>}
      <div className="mt-4 flex justify-end"><Button onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save configuration"}</Button></div>
    </section>
  );
}
