import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  CONTACT_ELIGIBILITY, CONTACT_PERMISSIONS, CONTACT_SOURCES, PARTNER_CATEGORIES, PARTNER_REGIONS, PARTNER_SOURCES, PARTNER_STAGES, SIZE_TIERS,
  normalizeDomain, optionLabel, websiteFromDomain,
} from "@/lib/sales/partners";
import { assignmentPatch } from "@/lib/sales/card-assignment";
import { staffName, type SalesCtx } from "./SalesShell";
import { selectCls } from "./ProspectList";

type Contact = Omit<Tables<"diq_sales_partner_contacts">, "diq_sales_contact_holds">;
const toLocalInput = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export function PartnerDetail({ ctx, id }: { ctx: SalesCtx; id: string }) {
  const qc = useQueryClient();
  const back = <Link to="/sales" search={{ view: "partners" }} className="mb-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">Back to Find Partners</Link>;
  const p = useQuery({ queryKey: ["diq-sales-partner", id], queryFn: async () => { const r = await supabase.from("diq_sales_partners").select("*").eq("id", id).maybeSingle(); if (r.error) throw r.error; return r.data; } });
  const contacts = useQuery({ queryKey: ["diq-sales-partner-contacts", id], queryFn: async () => { const r = await supabase.from("diq_sales_partner_contacts").select("*").eq("partner_id", id).order("created_at"); if (r.error) throw r.error; return r.data; } });
  const [busy, setBusy] = useState(false); const [editing, setEditing] = useState<Contact | null | undefined>(undefined);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("diq-sales-partner") });

  if (p.isPending) return <p role="status">Loading…</p>;
  if (!p.data) return <div><p className="mb-3">This company doesn't exist or isn't yours to open.</p>{back}</div>;
  const pr = p.data;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); const v = (k: string) => (String(fd.get(k) ?? "").trim() || null);
    const rawSite = v("website"); const domain = normalizeDomain(rawSite);
    if (rawSite && !domain) { toast.error("Enter the company website as a plain address such as example.com, or leave it blank."); return; }
    const next = v("next_step_at");
    const patch: Record<string, string | null> = { name: v("name") ?? pr.name, domain, website: websiteFromDomain(domain), category: v("category") ?? pr.category, region: v("region") ?? pr.region, hq_location: v("hq_location"),
      size_tier: v("size_tier") ?? pr.size_tier, stage: v("stage") ?? pr.stage, next_step: v("next_step"), next_step_at: next ? new Date(next).toISOString() : null, notes: v("notes") };
    if (ctx.role === "manager") {
      const change = assignmentPatch(pr.owner_id, v("owner"));
      if ("assigned_rep" in change) { if (!window.confirm(change.assigned_rep ? "Change this company's owner?" : "Remove this company's owner?")) return; patch["owner_id"] = change.assigned_rep ?? null; }
    }
    setBusy(true); const r = await supabase.from("diq_sales_partners").update(patch as never).eq("id", id); setBusy(false);
    if (r.error) toast.error(r.error.code === "23505" ? "Another saved company already uses that name or website." : r.error.message); else { toast.success("Company saved"); void refresh(); }
  };

  return <>
    {back}
    <PageHeader eyebrow="Partner company · business-development prospect" title={pr.name} description={`${optionLabel(PARTNER_CATEGORIES, pr.category)} · ${optionLabel(PARTNER_STAGES, pr.stage)}`}
      action={pr.website ? <Button asChild variant="outline"><a href={pr.website} target="_blank" rel="noopener noreferrer">Website <ExternalLink className="ml-1 size-3.5" /></a></Button> : undefined} />
    <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
      <section className="rounded-lg border bg-card p-4" aria-label="Company profile">
        <h2 className="mb-3 font-semibold">Company profile</h2>
        <dl className="mb-4 grid gap-1 rounded-md bg-muted/50 p-3 text-xs">
          <div><dt className="inline font-semibold">Source: </dt><dd className="inline">{PARTNER_SOURCES[pr.source] ?? pr.source} · recorded {pr.source_date}</dd></div>
          {pr.source_note && <div><dt className="inline font-semibold">Source note: </dt><dd className="inline">{pr.source_note}</dd></div>}
          {pr.family_note && <div><dt className="inline font-semibold">Review: </dt><dd className="inline">{pr.family_note}</dd></div>}
          <div><dt className="inline font-semibold">Owner: </dt><dd className="inline">{staffName(ctx.staff, pr.owner_id)}</dd></div>
        </dl>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1 sm:col-span-2"><Label htmlFor="pd-name">Company name</Label><Input id="pd-name" name="name" defaultValue={pr.name} required maxLength={200} /></div>
          <div className="grid gap-1"><Label htmlFor="pd-website">Company website (if known)</Label><Input id="pd-website" name="website" defaultValue={pr.domain ?? ""} placeholder="example.com" /></div>
          <div className="grid gap-1"><Label htmlFor="pd-hq">Geography (city, state or country)</Label><Input id="pd-hq" name="hq_location" defaultValue={pr.hq_location ?? ""} maxLength={200} /></div>
          <Sel id="pd-category" name="category" label="Category" value={pr.category} options={PARTNER_CATEGORIES} />
          <Sel id="pd-region" name="region" label="Region" value={pr.region} options={PARTNER_REGIONS} />
          <Sel id="pd-size" name="size_tier" label="Size" value={pr.size_tier} options={SIZE_TIERS} />
          <Sel id="pd-stage" name="stage" label="Pipeline stage" value={pr.stage} options={PARTNER_STAGES} />
          <div className="grid gap-1"><Label htmlFor="pd-next">Next step</Label><Input id="pd-next" name="next_step" defaultValue={pr.next_step ?? ""} maxLength={500} /></div>
          <div className="grid gap-1"><Label htmlFor="pd-next-at">Next step date</Label><Input id="pd-next-at" name="next_step_at" type="datetime-local" defaultValue={toLocalInput(pr.next_step_at)} /></div>
          {ctx.role === "manager" && <div className="grid gap-1 sm:col-span-2"><Label htmlFor="pd-owner">Owner</Label><select id="pd-owner" name="owner" className={selectCls} defaultValue={pr.owner_id ?? ""}><option value="">Unassigned</option>{pr.owner_id && !ctx.staff.some((s) => s.user_id === pr.owner_id) && <option value={pr.owner_id}>Current owner</option>}{ctx.staff.map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select></div>}
          <div className="grid gap-1 sm:col-span-2"><Label htmlFor="pd-notes">Notes</Label><Textarea id="pd-notes" name="notes" rows={4} defaultValue={pr.notes ?? ""} maxLength={5000} /></div>
          <p className="text-xs text-muted-foreground sm:col-span-2">Pipeline stage is your own tracking. "Active" should only be set once an agreement really exists.</p>
          <div className="sm:col-span-2"><Button disabled={busy}>{busy ? "Saving…" : "Save company"}</Button></div>
        </form>
      </section>

      <section className="rounded-lg border bg-card p-4" aria-label="Work contacts">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">Work contacts ({contacts.data?.length ?? 0})</h2><Button size="sm" onClick={() => setEditing(null)}><Plus className="mr-1 size-4" />Add contact</Button></div>
        <p className="mb-3 text-xs text-muted-foreground">Add people you found yourself, with where you found them. Verification, permission and eligibility to email are three separate checks; a contact is held out of every campaign until its source, permission, eligibility and country are recorded.</p>
        {contacts.isError ? <p role="alert" className="text-destructive">Could not load contacts.</p> : (contacts.data ?? []).length === 0 ? <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No contacts yet.</p> :
        <ul className="grid gap-2">{contacts.data!.map((c) => <li key={c.id} className="rounded-md border p-3 text-sm">
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-semibold">{c.full_name}</p><p className="text-xs text-muted-foreground">{c.role_title ?? "Role not recorded"}{c.email ? ` · ${c.email}` : " · no email"}</p></div><Button size="sm" variant="outline" onClick={() => setEditing(c)} aria-label={`Edit ${c.full_name}`}>Edit</Button></div>
          <div className="mt-2 flex flex-wrap gap-1 text-[11px]">
            <Chip ok={c.source !== ""}>Source: {optionLabel(CONTACT_SOURCES, c.source)}</Chip>
            <Chip ok={c.verification === "verified"}>{c.verification === "verified" ? "Verified" : "Not verified"}</Chip>
            <Chip ok={c.permission !== "unknown"}>Permission: {optionLabel(CONTACT_PERMISSIONS, c.permission)}</Chip>
            <Chip ok={c.eligibility === "eligible"}>{optionLabel(CONTACT_ELIGIBILITY, c.eligibility)}</Chip>
            <Chip ok={c.country === "US" || (!!c.country && c.country_reviewed)}>Country: {c.country ?? "unknown"}{c.country && c.country !== "US" ? (c.country_reviewed ? " (reviewed)" : " (not reviewed)") : ""}</Chip>
            {c.do_not_contact && <Chip ok={false}>Do not contact</Chip>}
          </div></li>)}</ul>}
      </section>
    </div>
    {editing !== undefined && <ContactDialog partnerId={id} userId={ctx.userId} contact={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); void refresh(); }} />}
  </>;
}

function Sel({ id, name, label, value, options }: { id: string; name: string; label: string; value: string; options: readonly { id: string; label: string }[] }) {
  return <div className="grid gap-1"><Label htmlFor={id}>{label}</Label><select id={id} name={name} className={selectCls} defaultValue={value}>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>;
}
function Chip({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <span className={`rounded-full border px-2 py-0.5 ${ok ? "border-primary/40 text-foreground" : "border-destructive/50 text-destructive"}`}>{children}</span>;
}

function ContactDialog({ partnerId, userId, contact, onClose, onSaved }: { partnerId: string; userId: string; contact: Contact | null; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget); const v = (k: string) => (String(fd.get(k) ?? "").trim() || null);
    const country = v("country")?.toUpperCase() ?? null;
    if (country && !/^[A-Z]{2}$/.test(country)) { toast.error("Use the two-letter country code, such as US, CA or GB."); return; }
    const row = { full_name: v("full_name") ?? "", role_title: v("role_title"), email: v("email"), phone: v("phone"), source: v("source") ?? "", source_note: v("source_note"), source_date: v("source_date"),
      permission: v("permission") ?? "unknown", eligibility: v("eligibility") ?? "unreviewed", verification: fd.get("verified") ? "verified" : "unverified", do_not_contact: !!fd.get("do_not_contact"), country, country_reviewed: !!fd.get("country_reviewed") };
    setBusy(true);
    const r = contact ? await supabase.from("diq_sales_partner_contacts").update(row).eq("id", contact.id) : await supabase.from("diq_sales_partner_contacts").insert({ ...row, partner_id: partnerId, created_by: userId });
    setBusy(false);
    if (r.error) { toast.error(r.error.code === "23505" ? "This company already has a contact with that email." : r.error.code === "23514" ? "Check the email address." : r.error.message); return; }
    toast.success("Contact saved"); onSaved();
  };
  const remove = async () => {
    if (!contact || !window.confirm(`Remove ${contact.full_name}?`)) return;
    const r = await supabase.from("diq_sales_partner_contacts").delete().eq("id", contact.id);
    if (r.error) toast.error(r.error.message); else { toast.success("Contact removed"); onSaved(); }
  };
  return <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{contact ? "Edit work contact" : "Add work contact"}</DialogTitle>
    <DialogDescription>Work contacts only, entered by you from a source you can name. Email addresses are never looked up or guessed.</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1"><Label htmlFor="ct-name">Full name</Label><Input id="ct-name" name="full_name" required maxLength={200} defaultValue={contact?.full_name ?? ""} /></div>
      <div className="grid gap-1"><Label htmlFor="ct-role">Role</Label><Input id="ct-role" name="role_title" maxLength={200} defaultValue={contact?.role_title ?? ""} /></div>
      <div className="grid gap-1"><Label htmlFor="ct-email">Work email</Label><Input id="ct-email" name="email" type="email" maxLength={320} defaultValue={contact?.email ?? ""} /></div>
      <div className="grid gap-1"><Label htmlFor="ct-phone">Work phone</Label><Input id="ct-phone" name="phone" type="tel" maxLength={80} defaultValue={contact?.phone ?? ""} /></div>
      <div className="grid gap-1"><Label htmlFor="ct-source">Where the contact came from</Label><select id="ct-source" name="source" className={selectCls} defaultValue={contact?.source ?? ""}>{CONTACT_SOURCES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <div className="grid gap-1"><Label htmlFor="ct-source-date">Source date</Label><Input id="ct-source-date" name="source_date" type="date" defaultValue={contact?.source_date ?? ""} /></div>
      <div className="grid gap-1 sm:col-span-2"><Label htmlFor="ct-source-note">Source note</Label><Input id="ct-source-note" name="source_note" maxLength={500} defaultValue={contact?.source_note ?? ""} /></div>
      <div className="grid gap-1"><Label htmlFor="ct-permission">Permission basis</Label><select id="ct-permission" name="permission" className={selectCls} defaultValue={contact?.permission ?? "unknown"}>{CONTACT_PERMISSIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <div className="grid gap-1"><Label htmlFor="ct-eligibility">Eligibility to email</Label><select id="ct-eligibility" name="eligibility" className={selectCls} defaultValue={contact?.eligibility ?? "unreviewed"}>{CONTACT_ELIGIBILITY.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <div className="grid gap-1"><Label htmlFor="ct-country">Country (two letters)</Label><Input id="ct-country" name="country" maxLength={2} placeholder="US" defaultValue={contact?.country ?? ""} /></div>
      <div className="grid content-end gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="verified" defaultChecked={contact?.verification === "verified"} />Contact verified as real and current</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="country_reviewed" defaultChecked={contact?.country_reviewed ?? false} />Non-US: jurisdiction reviewed</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="do_not_contact" defaultChecked={contact?.do_not_contact ?? false} />Do not contact</label>
      </div>
      <div className="flex flex-wrap justify-between gap-2 sm:col-span-2">{contact ? <Button type="button" variant="ghost" className="text-destructive" onClick={remove}>Remove contact</Button> : <span />}
        <div className="flex gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy ? "Saving…" : "Save contact"}</Button></div></div>
    </form></DialogContent></Dialog>;
}
