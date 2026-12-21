import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { SERVICE_OFFERS_STORAGE_READY } from "@/lib/release-gates";
import { SERVICE_OFFER_CATEGORIES, draftVins, emptyOfferDraft, validateServiceOffer, type ServiceOfferCategory, type ServiceOfferDraft } from "@/lib/dave/trade-up";

type Row = { id: string; title: string; details: string; disclaimer: string; service_category: string | null; amount: number | null; stacking: string | null; approved: boolean; starts_on: string | null; ends_on: string | null };
type Loose = { from: (t: string) => { select: (c: string) => { eq: (k: string, v: unknown) => { not: (k: string, o: string, v: null) => { order: (c: string, o: { ascending: boolean }) => PromiseLike<{ data: Row[] | null }> } } }; insert: (v: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>; update: (v: Record<string, unknown>) => { eq: (k: string, v: unknown) => PromiseLike<{ error: { message: string } | null }> } } };
const db = supabase as unknown as Loose;
const sel = "h-9 w-full rounded-md border bg-background px-2 text-sm";
const label = (c: string | null) => SERVICE_OFFER_CATEGORIES.find(([v]) => v === c)?.[1] ?? "Offer";

/** The values a saved offer row carries. Eligibility is structured; nothing is read from the offer's wording. */
export function offerInsert(d: ServiceOfferDraft, dealershipId: string, me: string, now: string) {
  const rule = Object.fromEntries(Object.entries(d.rule).filter(([, v]) => v !== undefined && v !== ""));
  return { dealership_id: dealershipId, title: d.title.trim(), details: d.terms.trim(), disclaimer: d.disclaimer.trim(), starts_on: d.startsOn, ends_on: d.endsOn || null, approved: true, approved_at: now, approved_by: me, created_by: me, service_category: d.category, amount: d.amount, stacking: d.stacking, eligibility: { vins: draftVins(d.vins), rule: Object.keys(rule).length ? rule : null } };
}

/** Manager-only (the surrounding settings render for managers; the database lets only managers write). */
export function ServiceOffersPanel({ dealershipId, me }: { dealershipId: string; me: string }) {
  const qc = useQueryClient();
  const key = ["service-offers", dealershipId];
  const offers = useQuery({ queryKey: key, enabled: SERVICE_OFFERS_STORAGE_READY, queryFn: async () => (await db.from("marketing_promotions").select("id, title, details, disclaimer, service_category, amount, stacking, approved, starts_on, ends_on").eq("dealership_id", dealershipId).not("service_category", "is", null).order("created_at", { ascending: false })).data ?? [] });
  const [d, setD] = useState<ServiceOfferDraft>({ ...emptyOfferDraft });
  const [tried, setTried] = useState(false);
  const errors = validateServiceOffer(d);
  const num = (s: string) => (s === "" ? undefined : Number(s));
  const save = async () => {
    setTried(true);
    if (errors.length || !SERVICE_OFFERS_STORAGE_READY) return;
    const { error } = await db.from("marketing_promotions").insert(offerInsert(d, dealershipId, me, new Date().toISOString()));
    if (error) { toast.error(error.message); return; }
    setD({ ...emptyOfferDraft }); setTried(false); qc.invalidateQueries({ queryKey: key });
  };
  const toggle = async (id: string, approved: boolean) => { const { error } = await db.from("marketing_promotions").update({ approved, approved_at: approved ? new Date().toISOString() : null, approved_by: approved ? me : null }).eq("id", id); if (error) toast.error(error.message); qc.invalidateQueries({ queryKey: key }); };
  return (
    <CollapsiblePanel id="mkt-service-offers" title="Service offers" icon={<Wrench className="size-4" />} tone="teal" defaultOpen={false} summary={SERVICE_OFFERS_STORAGE_READY ? `${offers.data?.filter((o) => o.approved).length ?? 0} approved for the service trade-up comparison` : "Not switched on yet — nothing is saved or shown to customers"}>
      <p className="mb-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">Offers a service customer may see in the keep-vs-upgrade comparison at this dealership. An upgrade rebate changes the customer's numbers only when it is approved, inside its dates and this car matches the VINs or rule you list here. Anything else is shown as "for manager review" and is not applied. Offers never combine unless you mark them stackable. A "potential CPO candidate" is never shown as certified. These do not appear in social posts.</p>
      {!SERVICE_OFFERS_STORAGE_READY && <p role="status" className="mb-3 rounded-lg border border-dashed px-3 py-2 text-sm">Saving is not switched on. This form checks an offer against the rules, but nothing is stored until the owner approves the storage change.</p>}
      {SERVICE_OFFERS_STORAGE_READY && <ul className="mb-3 space-y-1.5">{offers.data?.map((o) => <li key={o.id} className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"><div className="min-w-0 flex-1"><p className="font-semibold">{o.title} <span className="text-xs font-normal text-muted-foreground">· {label(o.service_category)}{o.amount !== null ? ` · $${o.amount.toLocaleString()}` : ""} · {o.stacking === "stackable" ? "stackable" : "does not stack"}</span></p><p className="text-xs text-muted-foreground">{o.details} · {o.disclaimer} · {o.starts_on ?? "…"} to {o.ends_on ?? "…"}</p></div><label className="flex items-center gap-1 text-xs"><Switch checked={o.approved} onCheckedChange={(v) => toggle(o.id, v)} />Approved</label></li>)}</ul>}
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="Offer category" className={sel} value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as ServiceOfferCategory | "" })}><option value="">Category…</option>{SERVICE_OFFER_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <Input aria-label="Offer title" placeholder="Title" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <Textarea aria-label="Exact approved terms" className="sm:col-span-2" rows={2} placeholder="Exact approved terms, word for word" value={d.terms} onChange={(e) => setD({ ...d, terms: e.target.value })} />
        <Input aria-label="Required disclaimer" className="sm:col-span-2" placeholder="Required disclaimer" value={d.disclaimer} onChange={(e) => setD({ ...d, disclaimer: e.target.value })} />
        <Input aria-label="Amount" type="number" min={0} placeholder="Amount in dollars, where it applies" value={d.amount ?? ""} onChange={(e) => setD({ ...d, amount: e.target.value === "" ? null : Number(e.target.value) })} />
        <select aria-label="Stacking rule" className={sel} value={d.stacking} onChange={(e) => setD({ ...d, stacking: e.target.value === "stackable" ? "stackable" : "none" })}><option value="none">Does not combine with other offers</option><option value="stackable">May combine with other stackable offers</option></select>
        <Textarea aria-label="Eligible VINs" className="sm:col-span-2" rows={2} placeholder="Eligible VINs, separated by commas or new lines" value={d.vins} onChange={(e) => setD({ ...d, vins: e.target.value })} />
        <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-5">
          <select aria-label="Rule: condition" className={sel} value={d.rule.condition ?? ""} onChange={(e) => { const { condition: _c, ...rest } = d.rule; const v = e.target.value; setD({ ...d, rule: v === "new" || v === "used" || v === "certified" ? { ...rest, condition: v } : rest }); }}><option value="">Any condition</option><option value="new">New</option><option value="used">Used</option><option value="certified">Certified (feed-verified)</option></select>
          <Input aria-label="Rule: make" placeholder="Make" value={d.rule.make ?? ""} onChange={(e) => setD({ ...d, rule: { ...d.rule, make: e.target.value } })} />
          <Input aria-label="Rule: model" placeholder="Model" value={d.rule.model ?? ""} onChange={(e) => setD({ ...d, rule: { ...d.rule, model: e.target.value } })} />
          <Input aria-label="Rule: from model year" type="number" placeholder="From year" value={d.rule.minYear ?? ""} onChange={(e) => { const { minYear: _m, ...rest } = d.rule; const v = num(e.target.value); setD({ ...d, rule: v === undefined ? rest : { ...rest, minYear: v } }); }} />
          <Input aria-label="Rule: to model year" type="number" placeholder="To year" value={d.rule.maxYear ?? ""} onChange={(e) => { const { maxYear: _m, ...rest } = d.rule; const v = num(e.target.value); setD({ ...d, rule: v === undefined ? rest : { ...rest, maxYear: v } }); }} />
        </div>
        <label className="text-xs">Effective from<Input aria-label="Effective from" type="date" value={d.startsOn} onChange={(e) => setD({ ...d, startsOn: e.target.value })} /></label>
        <label className="text-xs">Ends<Input aria-label="Ends" type="date" value={d.endsOn} onChange={(e) => setD({ ...d, endsOn: e.target.value })} /></label>
      </div>
      {tried && errors.length > 0 && <ul role="alert" className="mt-2 list-disc ps-5 text-sm text-destructive">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {tried && !errors.length && !SERVICE_OFFERS_STORAGE_READY && <p role="status" className="mt-2 text-sm">This offer passes the rules. It was not saved because saving is not switched on.</p>}
      <Button className="mt-2" size="sm" onClick={save}>{SERVICE_OFFERS_STORAGE_READY ? "Approve and save service offer" : "Check this offer"}</Button>
    </CollapsiblePanel>
  );
}
