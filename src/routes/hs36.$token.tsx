import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ShieldCheck, Car, FolderLock, Camera, Wrench, CloudLightning, Store, Gift, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { HS36_URL, MARKETPLACE_URL } from "@/lib/hs36/contract";

export const Route = createFileRoute("/hs36/$token")({
  head: () => ({ meta: [
    { title: "Your HarborShield ThreeSixty invitation" }, { name: "description", content: "A private invitation from your dealership to HarborShield ThreeSixty — you decide whether to join and what to share." },
    { property: "og:title", content: "Your HarborShield ThreeSixty invitation" }, { property: "og:description", content: "A private invitation from your dealership. You decide whether to join and what to share." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: Page,
});

const BENEFITS = [
  [Car, "Vehicle vault", "Keep your vehicle's details in one place in your own HarborShield account."],
  [FolderLock, "Documents", "Store titles, warranties and receipts privately. You choose what, if anything, to share."],
  [Camera, "Photos", "Save condition photos for your records."],
  [Wrench, "Service & body-shop messages", "Message service providers where HarborShield supports it."],
  [CloudLightning, "Property & weather alerts", "Weather and safety alerts for the places you choose."],
  [Store, "DealerIQ Marketplace", "When it's time to trade or sell, start from the Marketplace."],
] as const;

function Page() {
  const { token } = Route.useParams();
  const q = useQuery({ queryKey: ["hs36-view", token], queryFn: async () => { const { data, error } = await supabase.rpc("hs36_invitation_view", { _token: token }); if (error) throw error; return data?.[0] ?? null; } });
  const [c, setC] = useState({ vehicle: false, docs: false, photos: false, dealer: false, join: false });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const v = q.data;
  const respond = async (accept: boolean) => {
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc("hs36_respond", { _token: token, _accept: accept, _share_vehicle: c.vehicle, _share_documents: c.docs, _share_photos: c.photos, _share_with_dealer: c.dealer, _terms: c.join });
    setBusy(false); if (error) setErr(error.message); else q.refetch();
  };
  const updateSharing = async (n: { vehicle: boolean; docs: boolean; photos: boolean; dealer: boolean }) => {
    const { error } = await supabase.rpc("hs36_update_sharing", { _token: token, _share_vehicle: n.vehicle, _share_documents: n.docs, _share_photos: n.photos, _share_with_dealer: n.dealer });
    if (error) setErr(error.message); else q.refetch();
  };
  const market = (path: string) => { void supabase.rpc("hs36_track_marketplace", { _token: token }); window.open(`${MARKETPLACE_URL}${path}`, "_blank", "noopener"); };
  const Box = ({ k, label, disabled }: { k: keyof typeof c; label: string; disabled?: boolean }) => (
    <label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${disabled ? "opacity-50" : ""}`}><input type="checkbox" className="mt-0.5 size-4" disabled={disabled} checked={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.checked, ...(k === "vehicle" && !e.target.checked ? { docs: false, photos: false } : {}) })} /><span>{label}</span></label>
  );

  return (
    <main className="min-h-screen bg-sidebar px-4 py-8 text-sidebar-accent-foreground">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-sidebar-primary text-sidebar-primary-foreground"><ShieldCheck className="size-6" /></span><div><p className="text-xs uppercase tracking-widest text-sidebar-primary">Private invitation</p><h1 className="font-display text-2xl font-extrabold">HarborShield ThreeSixty</h1></div></header>
        {q.isLoading && <p role="status">Loading your invitation…</p>}
        {!q.isLoading && !v && <section className="rounded-2xl bg-card p-6 text-card-foreground"><h2 className="font-display text-lg font-bold">This invitation link isn't valid</h2><p className="mt-1 text-sm text-muted-foreground">Ask your salesperson for a new link.</p></section>}
        {v && (
          <section className="space-y-5 rounded-2xl bg-card p-5 text-card-foreground shadow-lift sm:p-6">
            <div>
              <p className="text-lg font-semibold">Hi {v.customer_first_name}, {v.salesperson_name} at {v.dealership_name} invited you{v.vehicle_title ? ` with your ${v.vehicle_title}` : ""}.</p>
              {v.gift_months > 0 && <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-accent/15 px-3 py-1 text-sm font-semibold text-accent-foreground"><Gift className="size-4" />{v.gift_months} months complimentary, courtesy of {v.dealership_name}</p>}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">{BENEFITS.map(([I, t, d]) => <li key={t} className="flex gap-3 rounded-xl border p-3"><I className="mt-0.5 size-5 shrink-0 text-primary" /><div><p className="text-sm font-semibold">{t}</p><p className="text-xs text-muted-foreground">{d}</p></div></li>)}</ul>
            {v.status === "invited" && (
              <div className="space-y-3">
                <p className="text-sm font-semibold">You choose what to share. Everything starts off.</p>
                <Box k="vehicle" label={`Add my vehicle's basic details (VIN, year, make, model${v.vehicle_title ? "" : ""}) to my HarborShield profile`} />
                <Box k="docs" label="Allow my dealership's delivery documents to be added (only ones I approve later)" disabled={!c.vehicle} />
                <Box k="photos" label="Allow my dealership's vehicle photos to be added" disabled={!c.vehicle} />
                <Box k="dealer" label={`Let ${v.dealership_name} see that I joined and which items I shared`} />
                <p className="text-xs text-muted-foreground">Your deal, credit, finance and insurance records are never sent to HarborShield. Joining doesn't let the dealership send you marketing. You own your HarborShield data and can change these choices any time from this page.</p>
                <Box k="join" label="Yes, I want to join HarborShield ThreeSixty" />
                {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
                <div className="flex flex-wrap gap-2"><Button disabled={busy || !c.join} onClick={() => respond(true)}>Accept invitation</Button><Button variant="outline" disabled={busy} onClick={() => respond(false)}>No thanks</Button></div>
                <p className="text-xs text-muted-foreground">Expires {new Date(v.expires_at).toLocaleDateString()}. This link works once.</p>
              </div>
            )}
            {v.status === "accepted" && (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-base font-semibold text-kpi-green"><CheckCircle2 className="size-5" />You accepted — thank you!</p>
                <p className="text-sm">{v.hs36_sync_status === "sent" ? "HarborShield will email you to finish creating your account." : "Your HarborShield account isn't created automatically yet: HarborShield and DealerIQ are still connecting. You can create your own account now at HarborShield360.com."}</p>
                <a href={HS36_URL} target="_blank" rel="noopener noreferrer" className="inline-flex"><Button variant="outline">Open HarborShield360.com</Button></a>
                <div className="rounded-xl border p-3">
                  <p className="mb-2 text-sm font-semibold">Your sharing choices</p>
                  {([["vehicle", "Vehicle details on my profile", v.share_vehicle], ["docs", "Dealership delivery documents", v.share_documents], ["photos", "Dealership vehicle photos", v.share_photos], ["dealer", `${v.dealership_name} can see what I shared`, v.share_with_dealer]] as const).map(([k, l, on]) => (
                    <label key={k} className="flex items-center justify-between gap-2 py-1.5 text-sm"><span>{l}</span><input type="checkbox" className="size-4" checked={on} disabled={(k === "docs" || k === "photos") && !v.share_vehicle}
                      onChange={(e) => updateSharing({ vehicle: k === "vehicle" ? e.target.checked : v.share_vehicle, docs: k === "docs" ? e.target.checked : v.share_documents, photos: k === "photos" ? e.target.checked : v.share_photos, dealer: k === "dealer" ? e.target.checked : v.share_with_dealer })} /></label>
                  ))}
                  {v.sharing_revoked_at && <p className="mt-1 text-xs text-muted-foreground">Sharing last reduced {new Date(v.sharing_revoked_at).toLocaleDateString()}.</p>}
                  {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
                </div>
                <div className="rounded-xl bg-gradient-to-br from-primary/10 to-accent/10 p-4">
                  <p className="font-semibold">Thinking about trading or selling later?</p>
                  <p className="text-xs text-muted-foreground">The DealerIQ Marketplace lets you check a value or list privately. A free private-party listing for members is planned but not active yet — Marketplace rules apply.</p>
                  <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" onClick={() => market("/car-value")}>Check my car's value</Button><Button size="sm" variant="outline" onClick={() => market("/sell")}>Sell privately</Button></div>
                </div>
              </div>
            )}
            {v.status === "declined" && <p className="text-sm">You declined this invitation. Nothing was created. Ask {v.dealership_name} if you change your mind.</p>}
            {(v.status === "expired" || v.status === "cancelled") && <p className="text-sm">This invitation is no longer active. Ask your salesperson for a new one.</p>}
          </section>
        )}
        <p className="text-center text-xs text-sidebar-foreground">Sent through DealerIQ on behalf of your dealership.</p>
      </div>
    </main>
  );
}
