import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GarageVerify } from "@/components/garage/GarageVerify";
import { useVerifiedShopper } from "@/components/garage/Garage";
import { garageSave } from "@/lib/garage/garage.functions";
import { networkAttribute, networkEnroll, networkLanding, networkMyOrgs } from "@/lib/network/network.functions";
import { enrollSchema, shareLink, totalText, type Bridge } from "@/lib/network/network";

const sel = "h-11 w-full rounded-md border border-input bg-background px-3 text-base";

/** The interactive part of /network: who sent the visitor (server-checked), the car they came for, and organization enrollment. */
export function NetworkJoin({ bridge }: { bridge: Bridge }) {
  const { verified, user } = useVerifiedShopper();
  const landing = useServerFn(networkLanding), attribute = useServerFn(networkAttribute), saveCar = useServerFn(garageSave), mine = useServerFn(networkMyOrgs), enroll = useServerFn(networkEnroll);
  const qc = useQueryClient();
  const info = useQuery({ queryKey: ["network", "landing", bridge.ref, bridge.v, bridge.listing], queryFn: () => landing({ data: { ref: bridge.ref, v: bridge.v, listing: bridge.listing } }), retry: false, staleTime: 60_000 });
  const orgs = useQuery({ queryKey: ["network", "orgs", user?.id ?? null], queryFn: () => mine({ data: {} }), enabled: verified && info.data?.ready === true, retry: false });
  const attributed = useRef(false);
  useEffect(() => { if (verified && bridge.ref && info.data?.org && !attributed.current) { attributed.current = true; void attribute({ data: { ref: bridge.ref } }).catch(() => { attributed.current = false; }); } }, [verified, bridge.ref, info.data?.org, attribute]);
  const [saved, setSaved] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [sent, setSent] = useState(false);
  const [f, setF] = useState({ kind: "employer" as "employer" | "lender", name: "", contactName: "", contactRole: "", sizeBand: "", applyUrl: "", attest: false });
  if (info.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  const ready = info.data?.ready === true, org = info.data?.org ?? null, car = info.data?.car ?? null;
  async function save() { if (!car) return; setBusy(true); setError(null); try { await saveCar({ data: { token: car.token } }); setSaved(true); toast.success("Saved in My Garage."); } catch (e) { setError(e instanceof Error ? e.message : "This car could not be saved."); } finally { setBusy(false); } }
  async function submit() {
    const p = enrollSchema.safeParse({ kind: f.kind, name: f.name, contactName: f.contactName, contactRole: f.contactRole, sizeBand: f.kind === "employer" && (f.sizeBand === "10-19" || f.sizeBand === "20+") ? f.sizeBand : null, applyUrl: f.kind === "lender" ? f.applyUrl.trim() : "", attest: f.attest });
    if (!p.success) { setError(f.kind === "employer" && !f.sizeBand ? "The employer network is for organizations with 10 or more employees." : "Check the organization name, your name and role, and confirm you are authorized. A lender link must start with https://."); return; }
    setBusy(true); setError(null);
    try { await enroll({ data: p.data }); setSent(true); void qc.invalidateQueries({ queryKey: ["network", "orgs"] }); } catch (e) { setError(e instanceof Error ? e.message : "Your enrollment could not be sent."); } finally { setBusy(false); }
  }
  return <div className="space-y-8">
    {!ready && <p className="rounded-lg border border-border p-4 text-sm">The DealerIQ network is not open yet. Enrollment and shopper requests are not being accepted. My Garage and vehicle pages work as they do today.</p>}
    {ready && bridge.ref && <section aria-label="Your invitation" className="rounded-lg border border-border p-4 text-sm">
      {org ? <><p className="text-base font-semibold">Welcome from {org.name}</p><p className="mt-1 text-muted-foreground">{org.name} shares DealerIQ as a free {org.kind === "employer" ? "employee" : "member"} benefit. It does not receive your name, the cars you look at or anything about your purchase.</p>
        {org.kind === "lender" && org.apply_url && <p className="mt-3"><a className="font-medium underline" href={org.apply_url} target="_blank" rel="noopener noreferrer">Apply directly with {org.name}</a><span className="block text-muted-foreground">Optional. This opens {org.name}'s own website; DealerIQ does not collect or see a loan application, and using it is not required to shop here.</span></p>}</>
        : <p>This invitation link is no longer active. You can still use DealerIQ for free.</p>}
    </section>}
    {ready && (bridge.v || bridge.listing) && <section aria-label="Your vehicle" className="rounded-lg border border-border p-4 text-sm">
      {car ? <><p className="text-base font-semibold">{car.title ?? "Vehicle"}</p><p className="text-muted-foreground">Listed by {car.dealer}</p>
        {!verified ? <div className="mt-3 space-y-2"><p>Verify your email to save this car in your private garage.</p><GarageVerify lang="en" pendingTitle={car.title} /></div>
          : saved ? <p className="mt-3">Saved. <Link className="font-medium underline" to="/my-garage">Open My Garage</Link></p>
          : <Button className="mt-3 min-h-11" disabled={busy} onClick={() => void save()}>Save to My Garage</Button>}</>
        : <p>This vehicle is not available through DealerIQ. It may be sold, or its dealership has not joined.</p>}
      {bridge.back && <p className="mt-3"><a className="underline" href={bridge.back}>Back to the marketplace</a></p>}
    </section>}
    <section aria-labelledby="nw-shop" className="space-y-2">
      <h2 id="nw-shop" className="font-display text-xl font-bold">Shoppers</h2>
      <p className="text-sm">Free. Save cars to a private garage, compare them, and ask dealerships for their best out-the-door offer without giving out your contact details.</p>
      <Button asChild variant="outline" className="min-h-11"><Link to="/my-garage">Open My Garage</Link></Button>
    </section>
    <section aria-labelledby="nw-org" className="space-y-3">
      <h2 id="nw-org" className="font-display text-xl font-bold">Employers and lenders</h2>
      <p className="text-sm">Free for employers with 10 or more employees and for credit unions and lenders. You get a link to share. You never receive a list of who used it, only totals. Every enrollment is reviewed by DealerIQ before a link is issued.</p>
      {ready && orgs.data?.orgs.map((o) => <div key={o.id} className="rounded-lg border border-border p-3 text-sm">
        <p className="font-semibold">{o.name} · {o.status === "pending" ? "Waiting for review" : o.status === "approved" ? "Approved" : o.status === "rejected" ? "Not approved" : "Link turned off"}</p>
        {o.status === "approved" && o.code && <><p className="mt-1 break-all">Your link: {shareLink(window.location.origin, o.code)}</p><p className="text-muted-foreground">People who joined through your link: {totalText(o.signups)} · who asked for offers: {totalText(o.requests)}. Totals only.</p></>}
      </div>)}
      {!ready ? null : !verified ? <div className="space-y-2"><p className="text-sm">Verify your work email to enroll your organization.</p><GarageVerify lang="en" /></div>
        : sent ? <p role="status" className="text-sm">Thank you. Your enrollment is waiting for review. No email was sent; check back here for your link.</p>
        : <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div><Label htmlFor="nj-kind">Organization type</Label><select id="nj-kind" className={sel} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value === "lender" ? "lender" : "employer" })}><option value="employer">Employer</option><option value="lender">Credit union or lender</option></select></div>
          <div><Label htmlFor="nj-name">Organization name</Label><Input id="nj-name" className="h-11 text-base" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><Label htmlFor="nj-cn">Your name</Label><Input id="nj-cn" className="h-11 text-base" value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></div>
          <div><Label htmlFor="nj-cr">Your role</Label><Input id="nj-cr" className="h-11 text-base" value={f.contactRole} onChange={(e) => setF({ ...f, contactRole: e.target.value })} /></div>
          {f.kind === "employer" ? <div><Label htmlFor="nj-size">Number of employees</Label><select id="nj-size" className={sel} value={f.sizeBand} onChange={(e) => setF({ ...f, sizeBand: e.target.value })}><option value="">Fewer than 10</option><option value="10-19">10 to 19</option><option value="20+">20 or more</option></select></div>
            : <div><Label htmlFor="nj-url">Your own loan application link (optional)</Label><Input id="nj-url" className="h-11 text-base" placeholder="https://" value={f.applyUrl} onChange={(e) => setF({ ...f, applyUrl: e.target.value })} /></div>}
          <label className="flex items-start gap-3 text-sm sm:col-span-2"><input type="checkbox" className="mt-0.5 size-5" checked={f.attest} onChange={(e) => setF({ ...f, attest: e.target.checked })} /><span>I am authorized to enroll this organization, the details above are accurate, and I accept the draft network terms (pending legal review).</span></label>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
          <Button type="submit" className="min-h-11 sm:col-span-2" disabled={busy}>{busy ? "Sending…" : "Ask to join"}</Button>
        </form>}
    </section>
    <section aria-labelledby="nw-dealer" className="space-y-2">
      <h2 id="nw-dealer" className="font-display text-xl font-bold">Dealerships</h2>
      <p className="text-sm">Listing your current inventory is free. A manager turns it on from the dealership's DealerIQ workspace, chooses whether to receive shopper requests, and can turn it off at any time.</p>
    </section>
  </div>;
}
