import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLE_LABELS } from "@/lib/modules";
import { importRoster } from "@/lib/team/roster.functions";
import { ROSTER_ROLES, rosterIssues, rosterRowSchema, type RosterRow, type RosterOutcome } from "@/lib/team/roster";
import { readRosterPdf } from "@/lib/team/roster-pdf";
import { supabase } from "@/integrations/supabase/client";

export function RosterImport({ dealershipId }: { dealershipId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const save = useServerFn(importRoster); const qc = useQueryClient();
  const [rows, setRows] = useState<RosterRow[]>([]); const [selected, setSelected] = useState<Set<number>>(new Set());
  const [sourceFile, setSourceFile] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [createInvites, setCreateInvites] = useState(false); const [sendEmails, setSendEmails] = useState(false);
  const [outcomes, setOutcomes] = useState<RosterOutcome[]>([]);
  const saved = useQuery({ queryKey: ["roster", dealershipId], queryFn: async () => {
    const [entries, details] = await Promise.all([
      supabase.from("team_roster_entries").select("id,full_name,email,phone,role,status").eq("dealership_id", dealershipId).order("created_at", { ascending: false }).limit(500),
      supabase.from("audit_events").select("entity_id,details").eq("dealership_id", dealershipId).eq("action", "team.roster_details").order("created_at", { ascending: false }).limit(1000),
    ]);
    if (entries.error || details.error) throw new Error("Saved roster could not be loaded");
    return entries.data.map(entry => { const detail = details.data.find(d => d.entity_id === entry.id)?.details; return { ...entry, job_title: detail && typeof detail === "object" && !Array.isArray(detail) && typeof detail['job_title'] === "string" ? detail['job_title'] : "" }; });
  } });
  const issues = rosterIssues(rows);
  const valid = rows.flatMap((_, i) => issues[i]?.length ? [] : [i]);
  const count = valid.filter(i => selected.has(i)).length;
  function edit(i: number, key: keyof RosterRow, value: string) {
    setRows(current => current.map((row, n) => n === i ? { ...row, [key]: value } : row)); setOutcomes([]);
  }
  function loadRows(next: RosterRow[], name: string) {
    setRows(next);
    const nextIssues = rosterIssues(next);
    setSelected(new Set(next.flatMap((_, i) => nextIssues[i]?.length ? [] : [i])));
    setSourceFile(name.slice(0, 200));
    setCreateInvites(false); setSendEmails(false); setOutcomes([]); setError("");
  }
  function loadSaved() {
    if (!saved.data?.length) return;
    const next: RosterRow[] = [];
    for (const entry of saved.data) {
      const role = rosterRowSchema.shape.role.safeParse(entry.role);
      if (!role.success) { setError("This roster includes Owner access, which cannot be changed through roster import."); return; }
      next.push({ full_name: entry.full_name, job_title: entry.job_title, email: entry.email ?? "", phone: entry.phone ?? "", role: role.data });
    }
    loadRows(next, "Saved employee roster");
  }
  async function upload(file: File) {
    setBusy(true); setError(""); setOutcomes([]); setRows([]); setSelected(new Set());
    try { loadRows(await readRosterPdf(file), file.name); }
    catch (e) { setError(e instanceof Error ? e.message : "PDF could not be read."); }
    finally { setBusy(false); }
  }
  async function confirm() {
    if (!count || !window.confirm(createInvites ? `Create ${count} dealership invitations${sendEmails ? " and email them" : " without sending emails"}?` : `Save ${count} employees to this dealership roster? No access or invitations will be created.`)) return;
    setBusy(true); setError("");
    try {
      const result = await save({ data: { dealershipId, rows: rows.filter((_, i) => selected.has(i) && !issues[i]?.length), sourceFile, createInvites, sendEmails } });
      setOutcomes(result);
      await Promise.all([qc.invalidateQueries({ queryKey: ["roster", dealershipId] }), qc.invalidateQueries({ queryKey: ["invitations", dealershipId] }), qc.invalidateQueries({ queryKey: ["team", dealershipId] })]);
    } catch (e) { setError(e instanceof Error ? e.message : "Import could not finish. Retry safely."); }
    finally { setBusy(false); }
  }
  return <section className="mb-8 min-w-0 space-y-4 border-y py-5" aria-label="Employee roster">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Employee roster</h2><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !saved.data?.length} onClick={loadSaved}><FolderOpen />Load saved roster{saved.data?.length ? ` (${saved.data.length})` : ""}</Button><Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><FileUp />{busy ? "Processing…" : "Upload roster PDF"}</Button></div></div>
    <input ref={input} className="hidden" type="file" aria-label="Upload roster PDF" accept=".pdf,application/pdf" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
    <p className="text-sm text-muted-foreground">Already a member or already invited? Roster import will not duplicate them. To finish with the person present, use “Onboard a salesperson now” below with the same work email; an earlier invitation does not block that setup.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {rows.length > 0 && <>
      <div className="flex flex-wrap items-center gap-3"><span role="status" className="text-sm">{rows.length} employees · {count} selected</span><Button variant="outline" size="sm" disabled={busy} onClick={() => setSelected(new Set(valid))}>Select all valid rows</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => setSelected(new Set())}>Clear selection</Button></div>
      <fieldset disabled={busy} className="min-w-0"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-sm"><thead className="border-b text-left"><tr>{["Select", "Full name", "Job title", "Work email", "Phone", "App permission", "Issues"].map(h => <th className="p-2" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i} className="border-b"><td className="p-2"><input type="checkbox" aria-label={`Select employee ${i + 1}`} disabled={Boolean(issues[i]?.length)} checked={selected.has(i) && !issues[i]?.length} onChange={e => setSelected(current => { const next = new Set(current); if (e.target.checked) next.add(i); else next.delete(i); return next; })} /></td>{(["full_name", "job_title", "email", "phone"] as const).map(key => <td className="p-2" key={key}><Input aria-label={`${key.replaceAll("_", " ")} row ${i + 1}`} className={key === "email" ? "min-w-52" : "min-w-36"} value={row[key]} maxLength={key === "phone" ? 30 : key === "email" ? 254 : key === "job_title" ? 160 : 120} onChange={e => edit(i, key, e.target.value)} /></td>)}<td className="p-2"><select aria-label={`App permission row ${i + 1}`} className="h-11 rounded-md border bg-background px-2" value={row.role} onChange={e => edit(i, "role", e.target.value)}>{ROSTER_ROLES.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></td><td className="min-w-40 p-2 text-destructive">{issues[i]?.join("; ")}</td></tr>)}</tbody></table></div>
      <p className="my-3 text-sm text-muted-foreground">Job titles do not grant access. Uploaded rows start as Sales Consultant; saved rows retain their recorded permissions. Admin manages this store, not ownership or platform Super Admin. Owner access is not available through roster import.</p>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={createInvites} onChange={e => { setCreateInvites(e.target.checked); if (!e.target.checked) setSendEmails(false); }} />Create dealership invitation links for selected employees</label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" disabled={!createInvites} checked={sendEmails} onChange={e => setSendEmails(e.target.checked)} />Also send invitation emails</label>
      </fieldset>
      <Button disabled={busy || count === 0} onClick={() => void confirm()}>{busy ? "Processing…" : createInvites ? `Confirm ${count} employees & invitations` : `Confirm ${count} employees`}</Button>
    </>}
    {outcomes.length > 0 && <ul aria-label="Import outcomes" className="divide-y text-sm" role="status">{outcomes.map((r, i) => <li key={i} className="py-2 break-words"><strong>{r.email}</strong> · {r.status}{r.issue && <p className="text-warning">{r.issue}</p>}</li>)}</ul>}
    {(saved.data?.length ?? 0) > 0 && <details><summary className="cursor-pointer text-sm font-medium">Saved employee roster ({saved.data?.length})</summary><ul className="divide-y text-sm">{saved.data?.map(r => <li key={r.id} className="py-3 break-words"><strong>{r.full_name}</strong> · {r.job_title || "Job title not recorded"}<div>{r.email} · {r.phone || "No phone"} · {ROLE_LABELS[r.role]} · {r.status}</div></li>)}</ul></details>}
    {saved.isError && <p className="text-sm text-destructive">Saved roster unavailable. <Button size="sm" variant="outline" onClick={() => void saved.refetch()}>Retry</Button></p>}
  </section>;
}