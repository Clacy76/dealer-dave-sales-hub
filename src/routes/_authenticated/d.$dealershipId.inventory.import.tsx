import { useMemo, useState } from "react";
import { isDealerOwner } from "@/lib/team/roles";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/use-workspace";
import { locationsQuery } from "@/lib/queries";
import { canEditInventory } from "@/lib/inventory/queries";
import { IMPORT_FIELDS, autoMap, downloadText, errorsToCSV, inspectCSV, planPartialImport, receivedSizeNote, sha256, validateRows, UNCLOSED_QUOTE_MESSAGE, type ImportField, type Mapping, type PartialPlan } from "@/lib/inventory/csv";
import { inventoryAdvisories } from "@/lib/inventory/integrity";
import { dealerScopeErrors, inventoryDiff, photoColumns } from "@/lib/inventory/review";
import { DEALERSYNC_FILE_NAME, vehicleBackupFingerprint } from "@/lib/inventory/dealersync-import";
import { importOwnerDealerSyncCsv } from "@/lib/inventory/dealersync-import.functions";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory/import")({
  validateSearch: (search: Record<string, unknown>): { provider?: "dealersync" } => ({ ...(search["provider"] === "dealersync" ? { provider: "dealersync" as const } : {}) }),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Import inventory CSV — DealerIQ Platform" },
      { name: "description", content: "Map columns, preview, validate and safely import a vehicle CSV." },
      { property: "og:title", content: "Import inventory CSV — DealerIQ Platform" },
      { property: "og:description", content: "Safe, repeatable CSV inventory import." },
    ],
  }),
  component: ImportPage,
});

function ImportPage() {
  const { dealershipId } = Route.useParams();
  const { provider } = Route.useSearch();
  const dealerSync = provider === "dealersync";
  const { roles, dealership } = useWorkspace(dealershipId);
  const { data: existing = [] } = useQuery({ queryKey: ["inventory-review", dealershipId], queryFn: async () => {
    const { data, error } = await supabase.from("vehicles").select("*").eq("dealership_id", dealershipId).order("id").limit(5000);
    if (error) throw error;
    return data ?? [];
  } });
  const { data: locations = [] } = useQuery(locationsQuery(dealershipId));
  const qc = useQueryClient();
  const nav = useNavigate();
  const runOwnerImport = useServerFn(importOwnerDealerSyncCsv);
  const [file, setFile] = useState<{ name: string; text: string; bytes: number; rows: string[][]; partial: Extract<PartialPlan, { ok: true }> | null } | null>(null);
  // A file that ended inside its last row: shown with what was received, and imported only after an explicit opt-in.
  const [cutOff, setCutOff] = useState<{ name: string; text: string; bytes: number; headers: number; complete: number; plan: PartialPlan } | null>(null);
  const [acceptPartial, setAcceptPartial] = useState(false);
  const [mapping, setMapping] = useState<Mapping>({});
  const [mode, setMode] = useState<"upsert" | "snapshot">("upsert");
  const [locationId, setLocationId] = useState("");
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(false);
  const [backupSha256, setBackupSha256] = useState<string | null>(null);

  const rows = useMemo(() => file?.rows ?? [], [file]);
  const headers = rows[0] ?? [];
  const body = useMemo(() => rows.slice(1), [rows]);
  const result = useMemo(() => validateRows(body, mapping), [body, mapping]);
  const advisories = useMemo(() => inventoryAdvisories(result.valid), [result.valid]);
  const mapped = mapping.vin !== undefined || mapping.stock_number !== undefined;
  const scopeErrors = dealership?.name.toLowerCase().replace(/\s/g, "") === "hilinemotors" ? dealerScopeErrors(headers, body, "HiLineMotors") : [];
  const diff = inventoryDiff(result.valid, existing);
  const photos = photoColumns(headers);

  if (dealerSync && !isDealerOwner(roles)) return <p>Only the dealership owner can approve a DealerSync import.</p>;
  if (!canEditInventory(roles)) return <p>Only owners, store admins and inventory staff can import inventory.</p>;

  async function onFile(f: File | undefined) {
    if (!f) return;
    setApproved(false);
    setBackupSha256(null);
    if (dealerSync && f.name !== DEALERSYNC_FILE_NAME) { setFile(null); toast.error(`Choose ${DEALERSYNC_FILE_NAME} for this owner approval.`); return; }
    if (f.size > 10 * 1024 * 1024) { toast.error("File is larger than 10 MB"); return; }
    setCutOff(null); setAcceptPartial(false);
    // Read every byte the browser has for this file and confirm the count, so a short read can never pass as a complete file.
    let bytes: Uint8Array;
    try { bytes = new Uint8Array(await f.arrayBuffer()); } catch { setFile(null); toast.error("The file could not be read. Choose it again."); return; }
    if (bytes.byteLength !== f.size) { setFile(null); toast.error(`Only ${bytes.byteLength.toLocaleString("en-US")} of ${f.size.toLocaleString("en-US")} bytes could be read. Nothing was imported; choose the file again.`); return; }
    const text = new TextDecoder("utf-8").decode(bytes);
    const inspected = inspectCSV(text);
    if (inspected.rows.length - 1 > 5000) { setFile(null); toast.error("Import is limited to 5,000 vehicle rows per file."); return; }
    if (inspected.incomplete) {
      setFile(null);
      if (dealerSync) { toast.error(UNCLOSED_QUOTE_MESSAGE); return; }
      setCutOff({ name: f.name, text, bytes: bytes.byteLength, headers: inspected.rows[0]?.length ?? 0, complete: Math.max(0, inspected.rows.length - 1), plan: planPartialImport(inspected) });
      return;
    }
    setFile({ name: f.name, text, bytes: bytes.byteLength, rows: inspected.rows, partial: null });
    setMapping(autoMap(inspected.rows[0] ?? []));
  }

  function usePartial() {
    if (!cutOff || !cutOff.plan.ok || !acceptPartial || dealerSync) return;
    setMode("upsert");
    setFile({ name: cutOff.name, text: cutOff.text, bytes: cutOff.bytes, rows: cutOff.plan.rows, partial: cutOff.plan });
    setMapping(autoMap(cutOff.plan.rows[0] ?? []));
    setCutOff(null);
  }

  async function downloadBackup() {
    if (!file || !dealerSync) return;
    setBusy(true);
    try {
      const vehicleRecordsSha256 = await vehicleBackupFingerprint(existing);
      const backup = {
        format: "dealeriq-hiline-pre-replace-backup-v1",
        dealershipId,
        dealership: dealership?.name ?? "HiLine Motors",
        exportedAt: new Date().toISOString(),
        sourceFile: file.name,
        sourceSha256: await sha256(file.text),
        vehicleRecordsSha256,
        vehicles: existing,
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `HiLineMotors-pre-replace-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setBackupSha256(vehicleRecordsSha256);
      toast.success(`Backup downloaded with ${existing.length} saved vehicle records.`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Backup could not be created."); }
    finally { setBusy(false); }
  }

  async function commit() {
    if (!file || scopeErrors.length || result.valid.length === 0 || (dealerSync && (!approved || !backupSha256))) return;
    setBusy(true);
    try {
      let data: string | null = null;
      if (dealerSync) {
        const approvedImport = await runOwnerImport({ data: {
          dealershipId, fileName: file.name, fileText: file.text, mapping,
          expectedDiff: diff, expectedBackupSha256: backupSha256, approved: true,
        } });
        if (!approvedImport.replacementComplete) {
          throw new Error("The vehicle import committed, but the absent-vehicle archive could not be verified. Check Import History, reload for a fresh backup and review before retrying.");
        }
        data = approvedImport.importId;
      } else {
        const shared = {
          _dealership_id: dealershipId,
          _location_id: (locationId || null) as string,
          _file_name: file.name,
          _file_sha256: await sha256(file.text),
          _mapping: Object.fromEntries(Object.entries(mapping).map(([k, i]) => [k, headers[i as number]])),
          _rows: result.valid,
          _errors: result.errors,
          _total_rows: body.length,
        };
        // A partial file goes only through the add-and-update entry point, which has no complete-list mode on the server.
        const directResult = file.partial ? await supabase.rpc("commit_inventory_import_partial", { ...shared, _skipped_rows: file.partial.skippedRows }) : await supabase.rpc("commit_inventory_import", { ...shared, _mode: mode });
        if (directResult.error) { toast.error(`Import failed, nothing was changed: ${directResult.error.message}`); return; }
        data = directResult.data;
      }
      // Separate pending mappings from inventory facts. Never replace a destination on reimport.
      const mappingRows = dealerSync ? [] : result.valid.filter(r => r.data.original_vehicle_url && r.data.external_vehicle_id);
      if (mappingRows.length) {
        const { data: stored = [] } = await supabase.from("vehicles").select("id, vin, stock_number").eq("dealership_id", dealershipId);
        let failed = 0;
        for (const row of mappingRows) {
          const matches = (stored ?? []).filter(v => (row.data.vin && v.vin === row.data.vin) || (row.data.stock_number && v.stock_number === row.data.stock_number));
          const match = matches.length === 1 ? matches[0] : undefined;
          if (!match) { failed++; continue; }
          const { data: existing } = await supabase.from("vehicle_destinations").select("destination_url, external_vehicle_id").eq("vehicle_id", match.id).maybeSingle();
          if (existing) {
            if (existing.destination_url !== row.data.original_vehicle_url || existing.external_vehicle_id !== row.data.external_vehicle_id) failed++;
            continue;
          }
          const { data: connection } = await supabase.from("print_connections").select("external_dealer_id").eq("dealership_id", dealershipId).maybeSingle();
          if (!row.data.external_dealer_id || connection?.external_dealer_id !== row.data.external_dealer_id) { failed++; continue; }
          const { error: mappingError } = await supabase.rpc("set_vehicle_destination", { _dealership_id: dealershipId, _vehicle_id: match.id, _external_id: String(row.data.external_vehicle_id), _url: String(row.data.original_vehicle_url), _provenance: `CSV ${file.name}, row ${row.row_number}; pending manager verification`, _verified: false, _replace: false });
          if (mappingError) failed++;
        }
        if (failed) toast.warning(`${failed} destination mappings need manager review; existing destinations were preserved.`);
        qc.invalidateQueries({ queryKey: ["print-destinations", dealershipId] });
      }
      qc.invalidateQueries({ queryKey: ["vehicles", dealershipId] });
      qc.invalidateQueries({ queryKey: ["inventory-imports", dealershipId] });
      qc.invalidateQueries({ queryKey: ["inventory-conflicts", dealershipId] });
      toast.success(dealerSync ? `Replacement finished; ${diff.notInFeed} absent vehicle${diff.notInFeed === 1 ? "" : "s"} soft-hidden.` : file.partial ? `Imported ${file.partial.completeRows} complete rows. 1 unfinished final row was skipped; vehicles not in the file were left unchanged.` : "Import finished");
      void data;
      nav({ to: "/d/$dealershipId/inventory/imports", params: { dealershipId } });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Import failed. Check import history before retrying."); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title={dealerSync ? "Owner DealerSync snapshot replacement" : "Import inventory CSV"} description={`Preview the actual file, download a backup, then explicitly confirm replacement for ${dealership?.name ?? "this dealership"}.`} action={<Link to="/d/$dealershipId/inventory" params={{ dealershipId }} className="text-sm text-primary hover:underline">Back to inventory</Link>} />

      {dealerSync && <div className="mb-6 rounded-lg border border-primary bg-card p-4 text-sm">
        <h2 className="font-semibold">HiLine only · one-time owner replacement · automatic sync remains locked</h2>
        <p className="mt-1 text-muted-foreground">Matched vehicles are updated. Saved vehicles absent from the validated snapshot are soft-hidden from active inventory, never deleted or marked sold. Vehicle IDs, QR links/targets, leads, deals, assignments, manual overrides and stored photos are preserved. Source photo URLs are not imported or fetched.</p>
      </div>}
      <section className="space-y-6">
        <div className="rounded-lg border bg-card p-4">
          <label className="block text-sm font-semibold" htmlFor="csv">1. Choose a CSV file</label>
          <input id="csv" type="file" accept=".csv,text/csv" className="mt-2 text-sm" onChange={(e) => onFile(e.target.files?.[0])} />
          {file && <p className="mt-2 text-sm text-muted-foreground">{file.name}: {body.length} data rows, {headers.length} columns · {file.bytes.toLocaleString("en-US")} bytes read</p>}
          {file?.partial && <p role="status" className="mt-2 rounded-md border border-primary p-3 text-sm"><b>Partial file · complete rows only.</b> {file.partial.completeRows} complete rows will be added or updated. 1 unfinished final row (row {file.partial.skippedFileRow}, starting on line {file.partial.skippedLine}) is skipped and not imported. Vehicles that are not in this file are left exactly as they are.</p>}
          {cutOff && <div role="alert" className="mt-3 space-y-2 rounded-md border border-destructive p-3 text-sm">
            <p className="font-semibold">This file ends in the middle of its last row, so it was not imported.</p>
            <p>{cutOff.name}: {receivedSizeNote(cutOff.bytes)}</p>
            <p>{cutOff.headers} columns and {cutOff.complete} complete vehicle rows were read. {cutOff.plan.ok ? `Row ${cutOff.plan.skippedFileRow} (vehicle ${cutOff.plan.skippedVehicleRow}, starting on line ${cutOff.plan.skippedLine}) stops inside a quoted field after ${cutOff.plan.skippedChars.toLocaleString("en-US")} characters.` : cutOff.plan.reason}</p>
            <p className="text-muted-foreground">Best fix: export or download the file again and check its size before choosing it. Missing values are never guessed.</p>
            {cutOff.plan.ok && <>
              <label className="flex items-start gap-2 rounded-md border p-3"><input type="checkbox" className="mt-1" checked={acceptPartial} onChange={(e) => setAcceptPartial(e.target.checked)} />
                <span>Import the <b>{cutOff.plan.completeRows} complete rows only</b> and skip the 1 unfinished final row. This runs as Add &amp; update: vehicles not in this file are not flagged, hidden or removed.</span></label>
              <Button type="button" variant="outline" disabled={!acceptPartial} onClick={usePartial}>Review the {cutOff.plan.completeRows} complete rows</Button>
            </>}
          </div>}
          {file && body.length === 0 && <p role="alert" className="mt-2 text-sm text-destructive">This file has no data rows. Nothing can be imported.</p>}
        </div>

        {file && headers.length > 0 && (
          <div className="rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold">2. Match columns</h2>
            <p className="text-xs text-muted-foreground">VIN or Stock # must be matched. Unmatched fields are left alone on existing vehicles.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {IMPORT_FIELDS.map((f) => (
                <label key={f.key} className="text-sm">
                  <span className="block text-muted-foreground">{f.label}</span>
                  <select aria-label={`Column for ${f.label}`} className="h-9 w-full rounded-md border bg-background px-2" value={mapping[f.key] ?? ""}
                    onChange={(e) => { setApproved(false); setBackupSha256(null); setMapping((m) => { const n = { ...m }; if (e.target.value === "") delete n[f.key as ImportField]; else n[f.key as ImportField] = Number(e.target.value); return n; }); }}>
                    <option value="">— not imported —</option>
                    {headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}

        {file && mapped && body.length > 0 && (
          <div className="rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold">3. Review</h2>
            <p className="mt-2 text-sm">{diff.adds} new · {diff.priceChanges} price changes · {diff.statusChanges} availability changes · {diff.conflicts} identity conflicts · {diff.notInFeed} saved vehicles absent. Missing vehicles are never deleted or marked sold.</p>
            {dealerSync && <p className="mt-2 text-sm font-medium">Expected after confirmation: {result.valid.length} feed vehicles in active inventory, {diff.notInFeed} absent vehicle{diff.notInFeed === 1 ? "" : "s"} hidden, {existing.length + diff.adds} total vehicle records retained.</p>}
            {scopeErrors.length > 0 && <p role="alert" className="mt-2 text-sm text-destructive">Import blocked: {scopeErrors.length} rows have another or missing DealerID; expected HiLineMotors.</p>}
            {photos.length > 0 && <p role="alert" className="mt-2 text-sm text-muted-foreground">Photo columns detected: {photos.join(", ")}. Photo URLs are not imported or fetched; upload verified photos on each vehicle.</p>}
            {photos.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No photo URL columns in this file. Existing approved photos remain unchanged.</p>}
            <div className="mt-2 flex flex-wrap gap-6 text-sm" aria-label="Validation summary">
              <span><b>{result.valid.length}</b> ready</span>
              <span className={result.errors.length ? "text-destructive" : ""}><b>{new Set(result.errors.map((e) => e.row)).size}</b> rows with errors (skipped)</span>
              <span><b>{result.duplicates.length}</b> duplicates in file (sent for review)</span>
            </div>
            {advisories.length > 0 && <div className="mt-3 border-s-2 border-primary pl-3 text-sm"><p className="font-semibold">Identity review required · {advisories.length} advisories</p><p className="text-xs text-muted-foreground">Format validation is not VIN verification. These warnings do not change your supplied values or certify a real vehicle.</p><ul className="mt-2 max-h-40 overflow-y-auto text-xs">{advisories.slice(0, 20).map((a, i) => <li key={i}>Row {a.row}: {a.message}</li>)}</ul></div>}
            {result.errors.length > 0 && (
              <div className="mt-3">
                <Button size="sm" variant="outline" onClick={() => downloadText(`${file.name.replace(/\.csv$/i, "")}-errors.csv`, errorsToCSV(result.errors))}>Download row errors</Button>
                <ul className="mt-2 max-h-40 overflow-y-auto text-xs text-destructive">
                  {result.errors.slice(0, 20).map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
                </ul>
              </div>
            )}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted text-left"><tr><th className="px-2 py-1">Row</th>{["vin", "stock_number", "year", "make", "model", "price", "condition", "status"].map((k) => <th key={k} className="px-2 py-1">{k}</th>)}</tr></thead>
                <tbody>{result.valid.slice(0, 10).map((r) => (
                  <tr key={r.row_number} className="border-t"><td className="px-2 py-1">{r.row_number}</td>{(["vin", "stock_number", "year", "make", "model", "price", "condition", "status"] as const).map((k) => <td key={k} className="px-2 py-1">{r.data[k] ?? ""}</td>)}</tr>
                ))}</tbody>
              </table>
              {result.valid.length > 10 && <p className="mt-1 text-xs text-muted-foreground">Showing first 10 of {result.valid.length}</p>}
            </div>

            {dealerSync ? <div className="mt-6 rounded-md border bg-muted/40 p-3 text-sm"><b>Full active-snapshot replacement.</b> The {diff.notInFeed} saved vehicle{diff.notInFeed === 1 ? "" : "s"} absent from this file will be soft-hidden from active inventory. Their records and history remain recoverable from Inventory filters and the downloaded backup.</div> : <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <fieldset className="space-y-2 text-sm">
                <legend className="font-semibold">Import type</legend>
                <label className="flex gap-2"><input type="radio" name="mode" checked={mode === "upsert"} onChange={() => setMode("upsert")} /><span><b>Add & update</b> (default). Vehicles not in this file are left alone.</span></label>
                <label className="flex gap-2"><input type="radio" name="mode" disabled={!!file.partial} checked={mode === "snapshot"} onChange={() => setMode("snapshot")} /><span><b>Complete inventory list.</b> Vehicles missing from a clean, complete file are flagged for review — never deleted or marked sold automatically.{file.partial && " Not available for a partial file."}</span></label>
              </fieldset>
              <label className="text-sm">
                <span className="font-semibold">Location for new vehicles</span>
                <select aria-label="Location for new vehicles" className="mt-1 h-9 w-full rounded-md border bg-background px-2" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                  <option value="">All locations / none</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
            </div>}
            {dealerSync && <div className="mt-6 rounded-md border bg-card p-4">
              <h3 className="text-sm font-semibold">4. Download the pre-replace backup</h3>
              <p className="mt-1 text-xs text-muted-foreground">This JSON contains all {existing.length} current HiLine vehicle records and checksums for the source file and backup. It downloads directly to your computer; no backup or CSV is uploaded to storage.</p>
              <Button type="button" variant="outline" className="mt-3" disabled={busy} onClick={downloadBackup}>{backupSha256 ? "Download backup again" : "Download required backup"}</Button>
              {backupSha256 && <p role="status" className="mt-2 text-xs text-primary">Backup downloaded and checksummed. You can now confirm replacement.</p>}
            </div>}
            {dealerSync && <div className="mt-6 rounded-md border bg-card p-4">
              <h3 className="text-sm font-semibold">5. Confirm Replace</h3>
              <label className="mt-3 flex items-start gap-2 rounded-md border p-3 text-sm">
                <input type="checkbox" className="mt-1" checked={approved} onChange={e => setApproved(e.target.checked)} />
                <span>I am the HiLine dealership owner and explicitly approve replacing the active inventory with these {result.valid.length} validated rows: {diff.adds} new, {diff.priceChanges + diff.statusChanges} price/availability updates, and {diff.notInFeed} absent vehicle{diff.notInFeed === 1 ? "" : "s"} soft-hidden. I confirmed the actual column mapping, downloaded the backup, and understand that photo URLs and QR targets are not changed.</span>
              </label>
            </div>}
            <Button className="mt-6" disabled={busy || result.valid.length === 0 || scopeErrors.length > 0 || (dealerSync && (!approved || !backupSha256 || result.errors.length > 0 || result.duplicates.length > 0 || diff.conflicts > 0))} onClick={commit}>{busy ? "Processing…" : dealerSync ? `Confirm Replace — ${result.valid.length} vehicles` : `Import ${result.valid.length} rows`}</Button>
          </div>
        )}
      </section>
    </>
  );
}
