import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Car } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { signedPhotoUrls } from "@/lib/inventory/queries";
import { customerName } from "@/lib/crm/queries";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import showroom from "@/assets/editorial-showroom.jpg";
import { useT } from "@/lib/i18n";
import { latestInquiryVehicle } from "@/lib/crm/inquiry-context";

type Lead = { id: string; first_name: string; last_name: string | null; status: string; vehicle_id: string | null; source: string; created_at: string };

/** Hero spotlight: the selected lead's REAL interested vehicle, or a neutral showroom image clearly labelled "no vehicle selected". */
export function VehicleSpotlight({ dealershipId, leads, preferredCustomerId }: { dealershipId: string; leads: Lead[]; preferredCustomerId: string | null }) {
  const t = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const ordered = [...leads].sort((a, b) => Number(!!b.vehicle_id) - Number(!!a.vehicle_id));
  const sel = leads.find((l) => l.id === picked) ?? leads.find((l) => l.id === preferredCustomerId) ?? ordered[0] ?? null;
  const v = useQuery({
    queryKey: ["spot-vehicle", dealershipId, sel?.id, sel?.vehicle_id], enabled: !!sel,
    queryFn: async () => {
      if (!sel) return { veh: null, photo: null, url: null };
      const vehicleId = await latestInquiryVehicle(dealershipId, sel.id, sel.vehicle_id);
      if (!vehicleId) return { veh: null, photo: null, url: null };
      const [veh, ph] = await Promise.all([
        supabase.from("vehicles").select("id, year, make, model, trim_level, stock_number, vin, status").eq("dealership_id", dealershipId).eq("id", vehicleId).maybeSingle(),
        supabase.from("vehicle_photos").select("storage_path, caption, approved").eq("dealership_id", dealershipId).eq("vehicle_id", vehicleId).order("approved", { ascending: false }).order("position").limit(1),
      ]);
      if (veh.error) throw veh.error;
      const photo = ph.data?.[0] ?? null;
      const urls = photo ? await signedPhotoUrls([photo.storage_path]) : {};
      return { veh: veh.data, photo, url: photo ? urls[photo.storage_path] ?? null : null };
    },
  });
  const veh = v.data?.veh;
  const candidateUrl = v.data?.url ?? null;
  const url = candidateUrl && candidateUrl !== failedUrl ? candidateUrl : null;
  const synthetic = !!v.data?.photo?.caption?.startsWith("SYNTHETIC SAMPLE");
  const title = veh ? [veh.year, veh.make, veh.model, veh.trim_level].filter(Boolean).join(" ") : sel ? t("home.noVehicle") : t("home.noLeads");

  const vehLine = veh ? [veh.stock_number && `Stock ${veh.stock_number}`, veh.vin && `VIN …${veh.vin.slice(-6)}`, veh.status?.replace(/_/g, " ")].filter(Boolean).join(" · ") : "";
  return (
    <section aria-labelledby="spotlight-h" className="editorial-spotlight">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">{t("home.spotlight")}</p>
        {leads.length > 1 && <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
          <span>{t("home.customer")}</span>
          <select aria-label="Choose customer" value={sel?.id ?? ""} onChange={(e) => setPicked(e.target.value)} className="min-h-11 max-w-48 rounded-md border-0 bg-transparent px-2 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            {ordered.map((l) => <option key={l.id} value={l.id}>{customerName(l)}</option>)}
          </select>
        </label>}
      </div>
      <figure className="relative overflow-hidden rounded-lg bg-muted">
        <div className="editorial-vehicle-image">
          {url ? <img key={url} src={url} alt={title} width={1920} height={1024} onError={() => setFailedUrl(url)} className="size-full object-contain" /> : <img src={showroom} alt="" width={1920} height={1024} className="size-full object-cover" />}
        </div>
        {!url && <figcaption className="absolute inset-x-0 bottom-0 bg-card/95 px-4 py-2 text-xs text-muted-foreground">{veh ? `${t("home.noPhoto")} · ` : ""}{t("home.illustration")}</figcaption>}
        {url && synthetic && <figcaption className="absolute inset-x-0 bottom-0 bg-card/95 px-4 py-2 text-xs">Synthetic sample photo · TEST inventory</figcaption>}
      </figure>
      <div className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <h2 id="spotlight-h" className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{title}</h2>
          {vehLine && <p className="mt-2 text-sm text-muted-foreground" dir="ltr">{vehLine}</p>}
          {v.isLoading && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
        </div>
        {sel ? <SpotDetails sel={sel} veh={veh ?? null} dealershipId={dealershipId} /> : <p className="max-w-xs text-sm text-muted-foreground">When a customer is assigned to you, their vehicle appears here.</p>}
      </div>
    </section>
  );
}

function SpotDetails({ sel, veh, dealershipId }: { sel: Lead; veh: { id: string } | null; dealershipId: string }) {
  const t = useT();
  return (
    <div className="shrink-0 space-y-3 sm:max-w-xs">
      <div>
        <p className="text-xs text-muted-foreground">{t("home.customer")}</p>
        <p className="text-base font-bold">{customerName(sel)}</p>
        <p className="text-xs capitalize text-muted-foreground">{t(`status.${sel.status}` as keyof typeof import("@/lib/i18n/messages").en) || sel.status.replace(/_/g, " ")} · {sel.source.replace(/_/g, " ")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" className="min-h-11"><Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: sel.id }}>{t("home.openLead")}<ArrowUpRight className="size-4" /></Link></Button>
        {veh && <Button asChild size="sm" variant="ghost" className="min-h-11 text-foreground"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: veh.id }}><Car className="size-4" />{t("leads.vehicle")}</Link></Button>}
      </div>
    </div>
  );
}
