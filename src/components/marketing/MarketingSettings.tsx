import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Settings2, Plug, Tag, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { CHANNELS, CHANNEL_IDS, type Channel } from "@/lib/marketing/channels";
import { useMarketingSettings } from "./MarketingStudio";
import { ServiceOffersPanel } from "./ServiceOffersPanel";

/** Owner/manager controls. RLS lets only managers write these tables. */
export function MarketingSettings({ dealershipId, me }: { dealershipId: string; me: string }) {
  const qc = useQueryClient();
  const s = useMarketingSettings(dealershipId);
  const [f, setF] = useState({ brand: "", banned: "guaranteed approval, everyone approved, no credit check, lowest price guaranteed", channels: CHANNEL_IDS.slice(0, 6) as Channel[], repSelf: false, start: "08:00", end: "20:00" });
  useEffect(() => { if (s.data) setF({ brand: s.data.brand_guidelines, banned: s.data.banned_phrases.join(", "), channels: s.data.allowed_channels as Channel[], repSelf: s.data.rep_self_approve_personal, start: s.data.posting_start.slice(0, 5), end: s.data.posting_end.slice(0, 5) }); }, [s.data]);
  const save = async () => {
    const { error } = await supabase.from("marketing_settings").upsert({ dealership_id: dealershipId, brand_guidelines: f.brand, banned_phrases: f.banned.split(",").map((x) => x.trim()).filter(Boolean), allowed_channels: f.channels, rep_self_approve_personal: f.repSelf, official_requires_manager: true, posting_start: f.start, posting_end: f.end, updated_by: me, updated_at: new Date().toISOString() });
    if (error) { toast.error(error.message); return; }
    await supabase.from("audit_events").insert({ dealership_id: dealershipId, actor_id: me, action: "marketing.settings_saved", entity: "marketing_settings", entity_id: dealershipId, details: { channels: f.channels, rep_self_approve_personal: f.repSelf } });
    toast.success("Marketing rules saved"); qc.invalidateQueries({ queryKey: ["marketing-settings", dealershipId] });
  };

  const accounts = useQuery({ queryKey: ["mkt-accounts", dealershipId], queryFn: async () => (await supabase.from("marketing_accounts").select("*").eq("dealership_id", dealershipId).order("created_at")).data ?? [] });
  const [acc, setAcc] = useState({ channel: "facebook" as Channel, scope: "official" as "official" | "personal", name: "", url: "" });
  const addAcc = async () => {
    const { error } = await supabase.from("marketing_accounts").insert({ dealership_id: dealershipId, channel: acc.channel, scope: acc.scope, display_name: acc.name, handle_or_url: acc.url || null, created_by: me });
    if (error) { toast.error(error.message); return; } setAcc({ ...acc, name: "", url: "" }); qc.invalidateQueries({ queryKey: ["mkt-accounts", dealershipId] });
  };
  const promos = useQuery({ queryKey: ["mkt-promos-all", dealershipId], queryFn: async () => (await supabase.from("marketing_promotions").select("*").eq("dealership_id", dealershipId).order("created_at", { ascending: false })).data ?? [] });
  const [pr, setPr] = useState({ title: "", details: "", disclaimer: "", starts: "", ends: "" });
  const addPromo = async () => {
    const { error } = await supabase.from("marketing_promotions").insert({ dealership_id: dealershipId, title: pr.title, details: pr.details, disclaimer: pr.disclaimer, starts_on: pr.starts || null, ends_on: pr.ends || null, approved: true, created_by: me });
    if (error) { toast.error(error.message); return; } setPr({ title: "", details: "", disclaimer: "", starts: "", ends: "" }); qc.invalidateQueries({ queryKey: ["mkt-promos-all", dealershipId] }); qc.invalidateQueries({ queryKey: ["mkt-promos", dealershipId] });
  };
  const togglePromo = async (id: string, approved: boolean) => { await supabase.from("marketing_promotions").update({ approved }).eq("id", id); qc.invalidateQueries({ queryKey: ["mkt-promos-all", dealershipId] }); qc.invalidateQueries({ queryKey: ["mkt-promos", dealershipId] }); };

  return (
    <div className="space-y-5">
      <CollapsiblePanel id="mkt-rules" title="Brand & approval rules" icon={<Settings2 className="size-4" />} tone="blue" summary={`${f.channels.length} channels allowed · official posts always need a manager · reps ${f.repSelf ? "may" : "may not"} self-approve personal posts`}>
        <div className="space-y-3">
          <div><Label htmlFor="mk-brand">Brand guidelines the AI must follow</Label><Textarea id="mk-brand" rows={4} value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} placeholder="Voice, words to use, logo rules, required disclaimers…" /></div>
          <div><Label htmlFor="mk-ban">Banned phrases (comma separated)</Label><Input id="mk-ban" value={f.banned} onChange={(e) => setF({ ...f, banned: e.target.value })} /></div>
          <fieldset><legend className="text-sm font-medium">Allowed channels</legend><div className="mt-1 flex flex-wrap gap-3">{CHANNEL_IDS.map((c) => <label key={c} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.channels.includes(c)} onChange={(e) => setF({ ...f, channels: e.target.checked ? [...f.channels, c] : f.channels.filter((x) => x !== c) })} />{CHANNELS[c].label}</label>)}</div></fieldset>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.repSelf} onCheckedChange={(v) => setF({ ...f, repSelf: v })} />Salespeople may approve their own personal-account posts (dealership official posts always need an owner or store admin)</label>
          <div className="flex gap-3"><div><Label htmlFor="mk-s">Posting window from</Label><Input id="mk-s" type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div><div><Label htmlFor="mk-e">to</Label><Input id="mk-e" type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></div></div>
          <Button onClick={save}>Save rules</Button>
        </div>
      </CollapsiblePanel>
      <CollapsiblePanel id="mkt-accounts" title="Allowed social accounts" icon={<Plug className="size-4" />} tone="teal" summary={`${accounts.data?.length ?? 0} listed · none connected for automatic publishing`}>
        <p className="mb-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">Listing an account tells your team where posts are allowed. Automatic publishing needs each platform's official, approved connection (Meta, TikTok, Google, your website's CMS); none is set up, so every account shows "Not connected" and posts are copied and published by hand.</p>
        <ul className="mb-3 space-y-1.5">{accounts.data?.map((a) => <li key={a.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><span className="font-semibold">{CHANNELS[a.channel as Channel]?.label}</span><span className="truncate">{a.display_name}</span><span className="text-xs text-muted-foreground">{a.scope}</span><span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase">Not connected</span><button aria-label={`Remove ${a.display_name}`} onClick={async () => { await supabase.from("marketing_accounts").delete().eq("id", a.id); qc.invalidateQueries({ queryKey: ["mkt-accounts", dealershipId] }); }}><Trash2 className="size-4 text-muted-foreground" /></button></li>)}</ul>
        <div className="grid gap-2 sm:grid-cols-[auto_auto_1fr_1fr_auto]">
          <select aria-label="Channel" value={acc.channel} onChange={(e) => setAcc({ ...acc, channel: e.target.value as Channel })} className="h-9 rounded-md border bg-background px-2 text-sm">{CHANNEL_IDS.map((c) => <option key={c} value={c}>{CHANNELS[c].label}</option>)}</select>
          <select aria-label="Account type" value={acc.scope} onChange={(e) => setAcc({ ...acc, scope: e.target.value as "official" | "personal" })} className="h-9 rounded-md border bg-background px-2 text-sm"><option value="official">Dealership official</option><option value="personal">Salesperson personal</option></select>
          <Input aria-label="Account name" placeholder="Account name" value={acc.name} onChange={(e) => setAcc({ ...acc, name: e.target.value })} />
          <Input aria-label="Profile link" placeholder="https://… (optional)" value={acc.url} onChange={(e) => setAcc({ ...acc, url: e.target.value })} />
          <Button size="sm" disabled={!acc.name.trim()} onClick={addAcc}>Add</Button>
        </div>
      </CollapsiblePanel>
      <CollapsiblePanel id="mkt-promos" title="Approved promotions" icon={<Tag className="size-4" />} tone="amber" summary={`${promos.data?.filter((p) => p.approved).length ?? 0} approved — the AI may only mention these`}>
        <ul className="mb-3 space-y-1.5">{promos.data?.map((p) => <li key={p.id} className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"><div className="min-w-0 flex-1"><p className="font-semibold">{p.title}</p><p className="text-xs text-muted-foreground">{p.details}{p.disclaimer && ` · ${p.disclaimer}`}{(p.starts_on || p.ends_on) && ` · ${p.starts_on ?? "…"} to ${p.ends_on ?? "…"}`}</p></div><label className="flex items-center gap-1 text-xs"><Switch checked={p.approved} onCheckedChange={(v) => togglePromo(p.id, v)} />Approved</label></li>)}</ul>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Promotion title" placeholder="Title, e.g. Free first oil change" value={pr.title} onChange={(e) => setPr({ ...pr, title: e.target.value })} />
          <Input aria-label="Details" placeholder="Exact offer wording" value={pr.details} onChange={(e) => setPr({ ...pr, details: e.target.value })} />
          <Input aria-label="Disclaimer" placeholder="Required disclaimer" value={pr.disclaimer} onChange={(e) => setPr({ ...pr, disclaimer: e.target.value })} />
          <div className="flex gap-2"><Input aria-label="Starts" type="date" value={pr.starts} onChange={(e) => setPr({ ...pr, starts: e.target.value })} /><Input aria-label="Ends" type="date" value={pr.ends} onChange={(e) => setPr({ ...pr, ends: e.target.value })} /></div>
        </div>
        <Button className="mt-2" size="sm" disabled={!pr.title.trim()} onClick={addPromo}>Add approved promotion</Button>
      </CollapsiblePanel>
      <ServiceOffersPanel dealershipId={dealershipId} me={me} />
    </div>
  );
}
