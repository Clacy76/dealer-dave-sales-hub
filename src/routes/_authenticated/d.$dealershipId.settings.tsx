import { PALETTES } from "@/lib/ui-prefs";
import { isDealerOwner } from "@/lib/team/roles";
import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { locationsQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/settings")({
  head: () => pageMeta("Dealership Settings — DealerIQ Sales Hub", "Configure dealership details and locations."),
  component: Settings,
});

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

function AssistantNameSetting({ dealershipId, owner }: { dealershipId: string; owner: boolean }) {
  const qc = useQueryClient();
  const cur = useQuery({ queryKey: ["assistant-name", dealershipId], queryFn: async () => (await supabase.from("dealerships").select("assistant_name").eq("id", dealershipId).maybeSingle()).data?.assistant_name ?? null });
  const [val, setVal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (name: string) => {
    setSaving(true);
    const { error } = await supabase.rpc("set_assistant_name", { _dealership_id: dealershipId, _name: name });
    setSaving(false);
    if (error) { toast.error(/check/i.test(error.message) ? "Use 1–40 letters, not \"D.A.I.V.E.\"." : error.message); return; }
    toast.success(name.trim() ? `Your assistant is now ${name.trim()}` : "Name reset to Your Assistant"); setVal(null);
    qc.invalidateQueries({ queryKey: ["assistant-name", dealershipId] });
  };
  return <section className="mb-6 border-s-2 border-primary px-4 py-3">
    <h2 className="text-sm font-semibold">Assistant name</h2>
    <p className="mt-1 text-xs text-muted-foreground">What everyone at this dealership sees on the dashboard and "Ask …" buttons. D.A.I.V.E. stays the customer-facing name.</p>
    {owner ? <form className="mt-3 flex max-w-md gap-2" onSubmit={e => { e.preventDefault(); void save(val ?? cur.data ?? ""); }}>
      <Input aria-label="Assistant name" placeholder="Your Assistant" maxLength={40} value={val ?? cur.data ?? ""} onChange={e => setVal(e.target.value)} />
      <Button type="submit" disabled={saving}>Save</Button>
      {cur.data && <Button type="button" variant="ghost" disabled={saving} onClick={() => void save("")}>Reset</Button>}
    </form> : <p className="mt-2 text-sm">{cur.data ?? "Your Assistant"} <span className="text-xs text-muted-foreground">· only the owner can change this</span></p>}
  </section>;
}

function Settings() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user } = useWorkspace(dealershipId);
  const locations = useQuery(locationsQuery(dealershipId));
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const canEdit = isManager(roles);
  const isOwner = isDealerOwner(roles);
  if (!dealership) return null;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const f = (k: string) => String(fd.get(k) ?? "");
    setBusy(true);
    const { error } = await supabase
      .from("dealerships")
      .update({
        name: f("name"), phone: f("phone") || null, email: f("email") || null, website: f("website") || null,
        brand_color: f("brand_color"), brand_palette: f("brand_palette") || null, dave_greeting: f("dave_greeting"), default_language: f("default_language"),
        lead_routing: f("lead_routing"), print_paper_size: f("print_paper_size"), inventory_source: f("inventory_source"),
        timezone: f("timezone"), onboarding_completed: true, updated_at: new Date().toISOString(),
      })
      .eq("id", dealershipId);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: user.id, action: "dealership.settings_updated", entity: "dealership", entity_id: dealershipId });
    toast.success("Settings saved.");
    qc.invalidateQueries({ queryKey: ["dealership", dealershipId] });
    qc.invalidateQueries({ queryKey: ["memberships"] });
  }

  async function addLocation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const f = (k: string) => String(fd.get(k) ?? "");
    const { error } = await supabase.from("locations").insert({ dealership_id: dealershipId, name: f("lname"), city: f("lcity") || null, state: f("lstate") || null, timezone: dealership!.timezone });
    if (error) { toast.error(error.message); return; }
    toast.success("Location added.");
    form.reset();
    qc.invalidateQueries({ queryKey: ["locations", dealershipId] });
  }

  const d = dealership;
  return (
    <>
      <PageHeader title="Settings" description="Branding, contact details, D.A.I.V.E., lead routing, and print defaults." />
      <AssistantNameSetting dealershipId={dealershipId} owner={isDealerOwner(roles)} />
      <Link to="/d/$dealershipId/offers" params={{ dealershipId }} className="mb-3 block rounded-xl border bg-card p-4 text-sm shadow-card hover:border-primary"><span className="font-semibold">Rates, incentives & extended warranties →</span><span className="block text-muted-foreground">Rebates, special rates, giveaways, guarantees and protection products D.A.I.V.E. can offer.</span></Link>
      <Link to="/d/$dealershipId/follow-up" params={{ dealershipId }} className="mb-6 block rounded-xl border bg-card p-4 text-sm shadow-card hover:border-primary"><span className="font-semibold">D.A.I.V.E. follow-up cadence & contact rules →</span><span className="block text-muted-foreground">Business hours, quiet hours, weekly limits, templates and cadences.</span></Link>
      <form onSubmit={save} className="space-y-8">
        <fieldset disabled={!canEdit} className="grid gap-4 rounded-lg border bg-card p-6 shadow-card md:grid-cols-2">
          <legend className="px-1 font-bold">Dealership</legend>
          <F label="Name" name="name" defaultValue={d.name} required />
          <F label="Main phone" name="phone" defaultValue={d.phone ?? ""} type="tel" />
          <F label="Contact email" name="email" defaultValue={d.email ?? ""} type="email" />
          <F label="Website" name="website" defaultValue={d.website ?? ""} type="url" />
          <div className="space-y-1.5">
            <Label htmlFor="timezone">Timezone</Label>
            <Input id="timezone" name="timezone" defaultValue={d.timezone} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="brand_color">Brand color</Label>
            <Input id="brand_color" name="brand_color" type="color" defaultValue={d.brand_color ?? "#E8772E"} className="h-9 w-24 p-1" />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="brand_palette">App color palette for your team</Label>
            <select id="brand_palette" name="brand_palette" defaultValue={d.brand_palette ?? ""} className={sel}>
              <option value="">DealerIQ default</option>
              {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">Default colors for everyone at this dealership. Anyone who picks their own colors, or day/night mode, keeps their choice.</p>
          </div>
        </fieldset>

        <fieldset disabled={!canEdit} className="grid gap-4 rounded-lg border bg-card p-6 shadow-card md:grid-cols-2">
          <legend className="px-1 font-bold">D.A.I.V.E. & leads</legend>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="dave_greeting">D.A.I.V.E.'s greeting</Label>
            <Textarea id="dave_greeting" name="dave_greeting" defaultValue={d.dave_greeting ?? ""} maxLength={300} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="default_language">Default language</Label>
            <select id="default_language" name="default_language" defaultValue={d.default_language} className={sel}>
              <option value="en">English</option><option value="es">Español</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead_routing">Lead routing</Label>
            <select id="lead_routing" name="lead_routing" defaultValue={d.lead_routing} className={sel}>
              <option value="round_robin">Round-robin</option>
              <option value="referral_first">Referring consultant first</option>
              <option value="manager_assign">Manager assigns</option>
            </select>
          </div>
        </fieldset>

        <fieldset disabled={!canEdit} className="grid gap-4 rounded-lg border bg-card p-6 shadow-card md:grid-cols-2">
          <legend className="px-1 font-bold">Inventory & printing</legend>
          <div className="space-y-1.5">
            <Label htmlFor="inventory_source">Inventory source</Label>
            <select id="inventory_source" name="inventory_source" defaultValue={d.inventory_source} className={sel}>
              <option value="manual">Manual entry</option><option value="csv">CSV upload</option>
              <option value="feed">Scheduled feed URL</option><option value="vauto">vAuto</option>
              <option value="cdk">CDK</option><option value="reynolds">Reynolds and Reynolds</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="print_paper_size">Default paper size</Label>
            <select id="print_paper_size" name="print_paper_size" defaultValue={d.print_paper_size} className={sel}>
              <option value="letter">US Letter</option><option value="legal">US Legal</option><option value="a4">A4</option>
            </select>
          </div>
        </fieldset>

        {canEdit && <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>}
      </form>

      <h2 className="mt-12 mb-3 text-lg font-bold">Locations</h2>
      <ul className="divide-y rounded-lg border bg-card">
        {locations.data?.map((l) => (
          <li key={l.id} className="p-4 text-sm"><span className="font-medium">{l.name}</span> <span className="text-muted-foreground">{[l.city, l.state].filter(Boolean).join(", ")}</span></li>
        ))}
      </ul>
      {isOwner && (
        <form onSubmit={addLocation} className="mt-4 flex flex-wrap items-end gap-3">
          <F label="New location" name="lname" required />
          <F label="City" name="lcity" />
          <F label="State" name="lstate" maxLength={2} />
          <Button type="submit" variant="outline">Add location</Button>
        </form>
      )}
    </>
  );
}

function F({ label, name, ...rest }: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...rest} />
    </div>
  );
}
