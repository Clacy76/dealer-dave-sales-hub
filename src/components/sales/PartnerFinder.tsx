import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, FileUp, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { readSalesPages } from "@/lib/sales/read-pages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  PARTNER_CATEGORIES, PARTNER_REGIONS, PARTNER_STAGES, SIZE_TIERS, STARTER_CATALOG, STARTER_SOURCE_LABEL, STARTER_SOURCE_NOTE,
  categoryLabel, familyNote, filterSaved, normalizeDomain, partnerStageLabel, previewPartnerCsv, regionLabel, searchCatalog, sizeLabel, websiteFromDomain,
  type CatalogEntry, type ImportPreview, type PartnerFilters,
} from "@/lib/sales/partners";
import { useSalesListSession } from "@/lib/sales/list-session";
import { staffName, type SalesCtx } from "./SalesShell";
import { selectCls } from "./ProspectList";

type SaveArgs = { name: string; domain?: string | null; category?: string; region?: string; size?: string; source: "starter_research" | "manual" | "csv_import"; sourceNote?: string | null; catalogKey?: string | null; family?: string | null; notes?: string | null };
export async function savePartner(a: SaveArgs) {
  const domain = normalizeDomain(a.domain);
  const r = await supabase.rpc("diq_sales_partner_save", {
    _name: a.name, _domain: domain ?? "", _website: websiteFromDomain(domain) ?? "", _category: a.category ?? "other", _region: a.region ?? "unknown", _size_tier: a.size ?? "unknown",
    _source: a.source, _source_note: a.sourceNote ?? "", _catalog_key: a.catalogKey ?? "", _family_note: a.family ?? "", _notes: a.notes ?? "",
  });
  if (r.error) return { ok: false as const, error: r.error.message };
  const row = r.data?.[0];
  if (!row) return { ok: false as const, error: "The company could not be saved. Try again." };
  if (!row.accessible || !row.partner_id) return { ok: false as const, error: `${a.name} is already saved by another DealerIQ Sales team member. Ask a sales manager before working it.` };
  return { ok: true as const, id: row.partner_id, existed: row.already_exists };
}

export function PartnerFinder({ ctx }: { ctx: SalesCtx }) {
  const qc = useQueryClient(); const navigate = useNavigate();
  const session = useSalesListSession(ctx.userId, ctx.role);
  const f = session.state.partner;
  const set = (patch: Partial<PartnerFilters>) => session.set({ partner: { ...f, ...patch } });
  const [adding, setAdding] = useState(false); const [importing, setImporting] = useState(false); const [saving, setSaving] = useState<string | null>(null);
  const saved = useQuery({ queryKey: ["diq-sales-partners"], queryFn: () => readSalesPages((from, to) => supabase.from("diq_sales_partners").select("*").order("name").order("id").range(from, to)) });
  const savedRows = useMemo(() => filterSaved(saved.data ?? [], f), [saved.data, f]);
  const savedByKey = useMemo(() => new Map((saved.data ?? []).map((p) => [p.name_key, p])), [saved.data]);
  const catalog = useMemo(() => searchCatalog(f), [f]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["diq-sales-partners"] });
  const open = (id: string) => navigate({ to: "/sales/partners/$partnerId", params: { partnerId: id } });

  const saveCandidate = async (c: CatalogEntry) => {
    if (saving) return; setSaving(c.key);
    const r = await savePartner({ name: c.name, category: c.category, region: c.region, source: "starter_research", sourceNote: STARTER_SOURCE_NOTE, catalogKey: c.key, family: familyNote(c.family) });
    setSaving(null);
    if (!r.ok) { toast.error(r.error); return; }
    await refresh(); toast.success(r.existed ? "Already in your partners" : `${c.name} saved to your partners`); await open(r.id);
  };

  return <div>
    <section className="rounded-lg border bg-card p-4 md:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="rounded-md bg-primary/10 p-2 text-primary"><Building2 className="size-5" /></span>
        <div><h2 className="font-semibold">Find companies that sell to dealerships</h2><p className="text-sm text-muted-foreground">CRM, DMS, finance, warranty and other vendors. These are business-development prospects, kept apart from dealerships and customer records.</p></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <div className="grid gap-1 sm:col-span-2"><Label htmlFor="partner-q">Company, website or category</Label>
          <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input id="partner-q" className="pl-8" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="AutoRaptor, lender, warranty…" maxLength={160} /></div></div>
        <Pick id="partner-category" label="Category" value={f.category} onChange={(category) => set({ category })} all="All categories" options={PARTNER_CATEGORIES} />
        <Pick id="partner-region" label="Region" value={f.region} onChange={(region) => set({ region })} all="All regions" options={PARTNER_REGIONS} />
        <Pick id="partner-size" label="Size" value={f.size} onChange={(size) => set({ size })} all="Any size" options={SIZE_TIERS} />
        <Pick id="partner-stage" label="Status" value={f.stage} onChange={(stage) => set({ stage })} all="Any status" options={PARTNER_STAGES} />
        {ctx.role === "manager" && <div className="grid gap-1 sm:col-span-2"><Label htmlFor="partner-owner">Owner</Label><select id="partner-owner" className={selectCls} value={f.owner} onChange={(e) => set({ owner: e.target.value })}><option value="">All owners</option><option value="none">Unassigned</option>{ctx.staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select></div>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setAdding(true)}><Plus className="mr-1 size-4" />Add company manually</Button>
        <Button variant="outline" onClick={() => setImporting(true)}><FileUp className="mr-1 size-4" />Import CSV</Button>
        {(f.q || f.category || f.region || f.size || f.stage || f.owner) && <Button variant="ghost" onClick={() => set({ q: "", category: "", region: "", size: "", stage: "", owner: "" })}>Clear filters</Button>}
      </div>
      <p role="note" className="mt-3 rounded-md border border-dashed p-3 text-xs text-muted-foreground"><b className="text-foreground">Outside company search: not connected.</b> Results come only from your saved directory and the Starter Research list below. Nothing here searches the web, the dealership directory, or looks up or guesses email addresses.</p>
    </section>

    <section className="mt-6" aria-label="Saved partner companies">
      <h2 className="mb-2 font-semibold">{ctx.role === "manager" ? "Team's saved partner companies" : "My saved partner companies"} ({savedRows.length})</h2>
      {saved.isError ? <p role="alert" className="text-destructive">Could not load saved companies: {(saved.error as Error).message}</p> :
      <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Company</th><th className="p-2">Category</th><th className="p-2">Region / size</th><th className="p-2">Status</th><th className="p-2">Owner</th><th className="p-2">Next step</th></tr></thead>
        <tbody>{savedRows.map((p) => <tr key={p.id} className="border-t align-top">
          <td className="p-2"><Link to="/sales/partners/$partnerId" params={{ partnerId: p.id }} className="font-medium text-primary hover:underline">{p.name}</Link>{p.domain && <div className="text-xs text-muted-foreground">{p.domain}</div>}</td>
          <td className="p-2">{categoryLabel(p.category)}</td>
          <td className="p-2 text-xs">{regionLabel(p.region)}<div className="text-muted-foreground">{sizeLabel(p.size_tier)}</div></td>
          <td className="p-2">{partnerStageLabel(p.stage)}</td>
          <td className="p-2 text-xs">{staffName(ctx.staff, p.owner_id)}</td>
          <td className="p-2 text-xs">{p.next_step ?? "—"}</td></tr>)}
          {savedRows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">{saved.isPending ? "Loading…" : (saved.data ?? []).length === 0 ? "No companies saved yet. Save one from Starter Research below, add one manually or import a CSV." : "No saved companies match these filters."}</td></tr>}</tbody>
      </table></div>}
    </section>

    <section className="mt-8" aria-label="Starter Research candidates">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">{STARTER_SOURCE_LABEL} candidates ({catalog.length} of {STARTER_CATALOG.length})</h2><span className="text-xs text-muted-foreground">Company names only · not the full 91-entry file</span></div>
      <p className="mb-3 text-sm text-muted-foreground">Research candidates only. None is a partner, a verified contact or someone cleared to email. No website, size or contact has been researched; you add those once you confirm them.</p>
      {catalog.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No Starter Research company matches. Starter Research has no size, status or owner, so those filters hide it. You can still add a company manually.</div> :
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{catalog.map((c) => { const hit = savedByKey.get(c.key); return <li key={`${c.category}-${c.key}`} className="rounded-lg border bg-card p-3">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold">{c.name}</h3><p className="text-xs text-muted-foreground">{categoryLabel(c.category)} · {regionLabel(c.region)}</p></div>
          <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Research candidate</span></div>
        {c.family && <p className="mt-2 rounded bg-muted/60 p-2 text-xs">{familyNote(c.family)}</p>}
        <div className="mt-3">{hit ? <Button size="sm" variant="outline" onClick={() => open(hit.id)} aria-label={`Open saved ${c.name}`}>Saved · Open</Button>
          : <Button size="sm" onClick={() => saveCandidate(c)} disabled={saving !== null} aria-label={`Save ${c.name} to my partners`}>{saving === c.key ? "Saving…" : "Save to my partners"}</Button>}</div>
      </li>; })}</ul>}
    </section>

    <AddPartnerDialog open={adding} onOpenChange={setAdding} onSaved={async (id) => { await refresh(); await open(id); }} />
    <ImportDialog open={importing} onOpenChange={setImporting} saved={saved.data ?? []} onDone={refresh} />
  </div>;
}

function Pick({ id, label, value, onChange, all, options }: { id: string; label: string; value: string; onChange: (v: string) => void; all: string; options: readonly { id: string; label: string }[] }) {
  return <div className="grid gap-1"><Label htmlFor={id}>{label}</Label><select id={id} className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}><option value="">{all}</option>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>;
}

function AddPartnerDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; onSaved: (id: string) => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); const v = (k: string) => String(fd.get(k) ?? "").trim();
    if (v("website") && !normalizeDomain(v("website"))) { toast.error("Enter the company website as a plain address such as example.com, or leave it blank."); return; }
    setBusy(true);
    const r = await savePartner({ name: v("name"), domain: v("website"), category: v("category"), region: v("region"), size: v("size"), source: "manual", sourceNote: v("source_note"), notes: v("notes") });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(r.existed ? "That company was already saved. Opening it." : "Company saved"); onOpenChange(false); await onSaved(r.id);
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Add partner company</DialogTitle><DialogDescription>A company you may want to approach. Saving it does not make it a partner.</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1 sm:col-span-2"><Label htmlFor="np-name">Company name</Label><Input id="np-name" name="name" required maxLength={200} /></div>
      <div className="grid gap-1 sm:col-span-2"><Label htmlFor="np-website">Company website (only if you know it)</Label><Input id="np-website" name="website" placeholder="example.com" maxLength={300} /></div>
      <div className="grid gap-1"><Label htmlFor="np-category">Category</Label><select id="np-category" name="category" className={selectCls} defaultValue="other">{PARTNER_CATEGORIES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <div className="grid gap-1"><Label htmlFor="np-region">Region</Label><select id="np-region" name="region" className={selectCls} defaultValue="unknown">{PARTNER_REGIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <div className="grid gap-1"><Label htmlFor="np-size">Size</Label><select id="np-size" name="size" className={selectCls} defaultValue="unknown">{SIZE_TIERS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <div className="grid gap-1"><Label htmlFor="np-source">Where did you find it?</Label><Input id="np-source" name="source_note" maxLength={300} placeholder="Trade show, referral…" /></div>
      <div className="grid gap-1 sm:col-span-2"><Label htmlFor="np-notes">Notes</Label><Textarea id="np-notes" name="notes" rows={3} maxLength={2000} /></div>
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={busy}>{busy ? "Saving…" : "Save company"}</Button></div>
    </form></DialogContent></Dialog>;
}

function ImportDialog({ open, onOpenChange, saved, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; saved: Parameters<typeof previewPartnerCsv>[1]; onDone: () => void | Promise<unknown> }) {
  const [text, setText] = useState(""); const [preview, setPreview] = useState<ImportPreview | null>(null); const [busy, setBusy] = useState(false); const [result, setResult] = useState<string | null>(null);
  const reset = () => { setText(""); setPreview(null); setResult(null); };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 500_000) { toast.error("That file is too large. Keep it under 500 KB."); return; }
    const t = await file.text(); setText(t); setPreview(previewPartnerCsv(t, saved)); setResult(null);
  };
  const run = async () => {
    if (!preview) return; setBusy(true); let added = 0; const failed: string[] = [];
    for (const row of preview.rows.filter((r) => r.importable)) {
      const r = await savePartner({ name: row.name, domain: row.domain, category: row.category, region: row.region, size: row.size, source: "csv_import", sourceNote: `CSV import, row ${row.line}`, catalogKey: row.catalogMatch?.key ?? null, family: familyNote(row.catalogMatch?.family), notes: row.notes });
      if (r.ok && !r.existed) added++; else failed.push(`Row ${row.line} (${row.name}): ${r.ok ? "already saved" : r.error}`);
    }
    setBusy(false); await onDone();
    setResult(`${added} ${added === 1 ? "company" : "companies"} imported.${failed.length ? ` ${failed.length} skipped: ${failed.slice(0, 5).join("; ")}` : ""}`); setPreview(null); setText("");
  };
  return <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}><DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Import partner companies from CSV</DialogTitle>
    <DialogDescription>Companies only. Columns: Company (required), Website, Category, Region, Size, Notes. Nothing is saved until you review the preview and press Import.</DialogDescription></DialogHeader>
    <div className="grid gap-3">
      <div className="grid gap-1"><Label htmlFor="imp-file">CSV file</Label><Input id="imp-file" type="file" accept=".csv,text/csv" onChange={(e) => void readFile(e.target.files?.[0])} /></div>
      <div className="grid gap-1"><Label htmlFor="imp-text">Or paste CSV text</Label><Textarea id="imp-text" rows={4} value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} placeholder={"Company,Website,Category,Region\nExample Vendor,example.com,CRM,US"} /></div>
      <div><Button type="button" variant="outline" disabled={!text.trim()} onClick={() => { setPreview(previewPartnerCsv(text, saved)); setResult(null); }}>Preview import</Button></div>
      {result && <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">{result}</p>}
      {preview && <div>
        {preview.fileIssues.map((m) => <p key={m} role="alert" className="mb-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm">{m}</p>)}
        <p className="mb-2 text-sm font-semibold">{preview.rows.length} rows read · {preview.importable} ready to import · {preview.rows.filter((r) => r.duplicateOf).length} duplicates · {preview.rows.filter((r) => r.issues.length).length} with issues</p>
        <div className="max-h-72 overflow-auto rounded-md border"><table className="w-full text-xs"><thead className="sticky top-0 bg-muted text-left"><tr><th className="p-2">Row</th><th className="p-2">Company</th><th className="p-2">Website</th><th className="p-2">Category</th><th className="p-2">Review</th></tr></thead>
          <tbody>{preview.rows.map((r) => <tr key={r.line} className="border-t align-top"><td className="p-2">{r.line}</td><td className="p-2 font-medium">{r.name || "—"}</td><td className="p-2">{r.domain ?? "—"}</td><td className="p-2">{categoryLabel(r.category)}</td>
            <td className="p-2">{r.duplicateOf ? <span className="font-semibold text-destructive">Duplicate, skipped: {r.duplicateOf.label}</span> : r.importable ? <span className="font-semibold text-primary">Will import</span> : <span className="font-semibold text-destructive">Skipped</span>}
              {r.catalogMatch && <div>Matches Starter Research: {r.catalogMatch.name}</div>}{r.issues.map((i) => <div key={i} className="text-muted-foreground">{i}</div>)}</td></tr>)}</tbody></table></div>
        <div className="mt-3 flex justify-end gap-2"><Button type="button" variant="outline" onClick={reset}>Clear</Button><Button type="button" disabled={busy || preview.importable === 0} onClick={run}>{busy ? "Importing…" : `Import ${preview.importable} ${preview.importable === 1 ? "company" : "companies"}`}</Button></div>
      </div>}
    </div></DialogContent></Dialog>;
}
