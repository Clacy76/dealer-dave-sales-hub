import { useState } from "react";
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
import { NetworkShare } from "./NetworkShare";
import { MIN_EMPLOYEES, enrollSchema, parseEmployees, totalText, type Bridge } from "@/lib/network/network";

const sel = "h-11 w-full rounded-md border border-input bg-background px-3 text-base";

/** The interactive part of /network: who sent the visitor (server-checked), the car they came for, and organization enrollment. */
export function NetworkJoin({ bridge }: { bridge: Bridge }) {
  const { verified, user } = useVerifiedShopper();
  const landing = useServerFn(networkLanding), attribute = useServerFn(networkAttribute), saveCar = useServerFn(garageSave), mine = useServerFn(networkMyOrgs), enroll = useServerFn(networkEnroll);
  const qc = useQueryClient();
  const info = useQuery({ queryKey: ["network", "landing", bridge.ref, bridge.v, bridge.listing], queryFn: () => landing({ data: { ref: bridge.ref, v: bridge.v, listing: bridge.listing } }), retry: false, staleTime: 60_000 });
  const orgs = useQuery({ queryKey: ["network", "orgs", user?.id ?? null], queryFn: () => mine({ data: {} }), enabled: verified && info.data?.enrollment === true, retry: false });
  const [joined, setJoined] = useState<"no" | "busy" | "yes" | "failed">("no");
  /** Counted only when a verified visitor chooses to; opening the link alone records nothing. */
  async function join() { if (!bridge.ref) return; setJoined("busy"); try { setJoined((await attribute({ data: { ref: bridge.ref } })).ok ? "yes" : "failed"); } catch { setJoined("failed"); } }
  const [saved, setSaved] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [sent, setSent] = useState(false);
  const [f, setF] = useState({ kind: "employer" as "employer" | "lender", name: "", contactName: "", contactRole: "", employees: "", applyUrl: "", attest: false });
  if (info.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  const ready = info.data?.ready === true, open = info.data?.enrollment === true, org = info.data?.org ?? null, car = info.data?.car ?? null;
  async function save() { if (!car) return; setBusy(true); setError(null); try { await saveCar({ data: { token: car.token } }); setSaved(true); toast.success("Saved in My Garage."); } catch (e) { setError(e instanceof Error ? e.message : "This car could not be saved."); } finally { setBusy(false); } }
  async function submit() {
    const kind = ready ? f.kind : "employer", employees = kind === "employer" ? parseEmployees(f.employees) : null;
    if (kind === "employer" && employees === null) { setError("Enter your exact number of employees as a whole number, for example 48."); return; }
    if (employees !== null && employees < MIN_EMPLOYEES) { setError("The employer network is for organizations with 10 or more employees."); return; }
    const p = enrollSchema.safeParse({ kind, name: f.name, contactName: f.contactName.trim(), contactRole: f.contactRole.trim(), employees, applyUrl: kind === "lender" ? f.applyUrl.trim() : "", attest: f.attest });
    if (!p.success) { setError(ready ? "Check the company name and confirm you are authorized. A lender link must start with https://." : "Check the company name and confirm you are authorized to ask for your company."); return; }
    setBusy(true); setError(null);
    try { await enroll({ data: p.data }); setSent(true); void qc.invalidateQueries({ queryKey: ["network", "orgs"] }); } catch (e) { setError(e instanceof Error ? e.message : "Your enrollment could not be sent."); } finally { setBusy(false); }
  }
  return <div className="space-y-8">
    {!open && <p className="rounded-lg border border-border p-4 text-sm">The DealerIQ network is not open yet. Enrollment and shopper requests are not being accepted. My Garage and vehicle pages work as they do today.</p>}
    {open && bridge.ref && <section aria-label="Your invitation" className="rounded-lg border border-border p-4 text-sm">
      {org ? <><p className="text-base font-semibold">Welcome from {org.name}</p><p className="mt-1 text-muted-foreground">{org.name} shares DealerIQ as a free {org.kind === "employer" ? "employee" : "member"} benefit. It does not receive your name, the cars you look at or anything about your purchase.</p>
        {!verified ? <div className="mt-3 space-y-2"><p>Optional: verify your email to use this benefit and keep a private garage.</p>{!(bridge.v || bridge.listing) && <GarageVerify lang="en" />}</div>
          : joined === "yes" ? <p role="status" className="mt-3">You're in. {org.name} sees one more in its total, never your name.</p>
          : <div className="mt-3 space-y-1"><Button className="min-h-11" disabled={joined === "busy"} onClick={() => void join()}>Use my {org.name} benefit</Button><p className="text-muted-foreground">Optional. This adds one to {org.name}'s total of people who used its link. Nothing else is shared.</p>{joined === "failed" && <p role="alert" className="text-destructive">This link could not be used. Please try again.</p>}</div>}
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
      <p className="text-sm">{ready ? "Free. Save cars to a private garage, compare them, and ask dealerships for their best out-the-door offer without giving out your contact details." : "Free. Save cars to a private garage and compare them at your own pace."}</p>
      <Button asChild variant="outline" className="min-h-11"><Link to="/my-garage">Open My Garage</Link></Button>
    </section>
    {open && !(bridge.ref && org) && <section aria-labelledby="nw-org" className="space-y-3">
      <h2 id="nw-org" className="font-display text-xl font-bold">{ready ? "Employers and lenders" : "Employers"}</h2>
      <p className="text-sm">{ready ? "Free for employers with 10 or more employees and for credit unions and lenders." : "Free for employers with 10 or more employees."} Ask for free employee-benefit access; every request is reviewed by DealerIQ before a link is issued. You never receive a list of who used your link, only a total.{!ready && " This is not a promise of discounts, financing approval or dealer offers."}</p>
      {orgs.data?.orgs.map((o) => <div key={o.id} className="rounded-lg border border-border p-3 text-sm">
        <p className="font-semibold">{o.name}{typeof o.employee_count === "number" ? ` · ${o.employee_count.toLocaleString("en-US")} employees reported` : ""}</p>
        <p className="mt-1"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${o.status === "approved" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>{o.status === "pending" ? "Pending approval" : o.status === "approved" ? "Approved" : o.status === "rejected" ? "Not approved" : "Link turned off"}</span></p>
        {o.status === "pending" && <p className="mt-2 text-muted-foreground">DealerIQ has not reviewed this yet. There is no link to share until it is approved. No email is sent; check back here with the same email.</p>}
        {o.status === "approved" && o.code && <><p className="mt-2">Your link and QR code to share with employees:</p><NetworkShare code={o.code} name={o.name} />
          <p className="mt-2 text-muted-foreground">Employees who verified their email and chose to use your link: {totalText(o.signups)}{ready ? ` · who asked for offers: ${totalText(o.requests)}` : ""}. A total only; you never see who.</p></>}
      </div>)}
      {!verified ? <div className="space-y-2"><p className="text-sm">Verify your work email to ask for access for your company.</p><GarageVerify lang="en" /></div>
        : sent ? <p role="status" className="text-sm">Thank you. Your request is pending DealerIQ approval. No email was sent; come back to this page with the same email to see your link.</p>
        : <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {user?.email && <p className="text-sm text-muted-foreground sm:col-span-2">Verified business email: {user.email}</p>}
          {ready && <div><Label htmlFor="nj-kind">Organization type</Label><select id="nj-kind" className={sel} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value === "lender" ? "lender" : "employer" })}><option value="employer">Employer</option><option value="lender">Credit union or lender</option></select></div>}
          <div><Label htmlFor="nj-name">Company name</Label><Input id="nj-name" className="h-11 text-base" autoComplete="organization" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          {f.kind === "employer" ? <div><Label htmlFor="nj-size">Number of employees</Label><Input id="nj-size" className="h-11 text-base" inputMode="numeric" placeholder="Exact number, 10 or more" value={f.employees} onChange={(e) => setF({ ...f, employees: e.target.value })} /></div>
            : <div><Label htmlFor="nj-url">Your own loan application link (optional)</Label><Input id="nj-url" className="h-11 text-base" placeholder="https://" value={f.applyUrl} onChange={(e) => setF({ ...f, applyUrl: e.target.value })} /></div>}
          <div><Label htmlFor="nj-cn">Your name (optional)</Label><Input id="nj-cn" className="h-11 text-base" autoComplete="name" value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></div>
          <div><Label htmlFor="nj-cr">Your role (optional)</Label><Input id="nj-cr" className="h-11 text-base" value={f.contactRole} onChange={(e) => setF({ ...f, contactRole: e.target.value })} /></div>
          <label className="flex items-start gap-3 text-sm sm:col-span-2"><input type="checkbox" className="mt-0.5 size-5" checked={f.attest} onChange={(e) => setF({ ...f, attest: e.target.checked })} /><span>I am authorized to ask for this on behalf of my company, the details above are accurate, and I am requesting free employee-benefit access under the draft network terms. The terms are not a binding contract and are pending legal review.</span></label>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
          <Button type="submit" className="min-h-11 sm:col-span-2" disabled={busy}>{busy ? "Sending…" : "Ask to join"}</Button>
        </form>}
    </section>}
    {ready && <section aria-labelledby="nw-dealer" className="space-y-2">
      <h2 id="nw-dealer" className="font-display text-xl font-bold">Dealerships</h2>
      <p className="text-sm">Listing your current inventory is free. A manager turns it on from the dealership's DealerIQ workspace, chooses whether to receive shopper requests, and can turn it off at any time.</p>
    </section>}
  </div>;
}
