import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Car, ImageOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { signedPhotoUrls } from "@/lib/inventory/queries";
import { customerName } from "@/lib/crm/queries";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import showroom from "@/assets/showroom-hero.jpg";

type Lead = { id: string; first_name: string; last_name: string | null; status: string; vehicle_id: string | null; source: string; created_at: string };

/** Hero spotlight: the selected lead's REAL interested vehicle, or a neutral showroom image clearly labelled "no vehicle selected". */
export function VehicleSpotlight({ dealershipId, leads, preferredCustomerId }: { dealershipId: string; leads: Lead[]; preferredCustomerId: string | null }) {
  const [picked, setPicked] = useState<string | null>(null);
  const ordered = [...leads].sort((a, b) => Number(!!b.vehicle_id) - Number(!!a.vehicle_id));
  const sel = leads.find((l) => l.id === picked) ?? leads.find((l) => l.id === preferredCustomerId) ?? ordered[0] ?? null;
  const v = useQuery({
    queryKey: ["spot-vehicle", sel?.vehicle_id], enabled: !!sel?.vehicle_id,
    queryFn: async () => {
      const [veh, ph] = await Promise.all([
        supabase.from("vehicles").select("id, year, make, model, trim_level, stock_number, vin, status").eq("id", sel!.vehicle_id!).maybeSingle(),
        supabase.from("vehicle_photos").select("storage_path, caption, approved").eq("vehicle_id", sel!.vehicle_id!).order("approved", { ascending: false }).order("position").limit(1),
      ]);
      if (veh.error) throw veh.error;
      const photo = ph.data?.[0] ?? null;
      const urls = photo ? await signedPhotoUrls([photo.storage_path]) : {};
      return { veh: veh.data, photo, url: photo ? urls[photo.storage_path] ?? null : null };
    },
  });
  const veh = sel?.vehicle_id ? v.data?.veh : null;
  const url = v.data?.url ?? null;
  const synthetic = !!v.data?.photo?.caption?.startsWith("SYNTHETIC SAMPLE");
  const title = veh ? [veh.year, veh.make, veh.model, veh.trim_level].filter(Boolean).join(" ") : sel ? "No vehicle selected" : "No leads yet";

  const vehLine = veh ? [veh.stock_number && `Stock ${veh.stock_number}`, veh.vin && `VIN …${veh.vin.slice(-6)}`, veh.status?.replace(/_/g, " ")].filter(Boolean).join(" · ") : "";
  return (
    <section aria-labelledby="spotlight-h" className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="relative aspect-[4/3] bg-muted sm:aspect-[16/10] lg:aspect-auto lg:h-[540px]">
        {url ? <img src={url} alt={title} className="size-full object-cover" /> : <img src={showroom} alt="" className="size-full object-cover opacity-60 grayscale-[40%]" />}
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-card/90 via-card/50 to-transparent" aria-hidden />
        <div className="absolute left-4 top-4 right-4 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary">Customer &amp; Vehicle Spotlight</p>
            <h2 id="spotlight-h" className="font-display text-xl font-extrabold sm:text-2xl">{title}</h2>
            {vehLine && <p className="text-xs font-semibold text-foreground/80">{vehLine}</p>}
          </div>
          {!url && <span className="inline-flex items-center gap-1 rounded-full border bg-card/85 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm"><ImageOff className="size-3.5" />{veh ? "No photo yet · showroom image" : "No vehicle selected · showroom image"}</span>}
          {synthetic && <span className="rounded-full border bg-card/85 px-3 py-1 text-[11px] font-medium shadow-sm backdrop-blur-sm">Synthetic sample photo</span>}
        </div>
        {sel && (
          <div className="absolute bottom-4 left-4 hidden w-72 rounded-lg border bg-card/92 p-4 shadow-lift backdrop-blur-sm sm:block">
            <SpotDetails sel={sel} veh={veh ?? null} dealershipId={dealershipId} />
          </div>
        )}
        {leads.length > 1 && (
          <div role="radiogroup" aria-label="Choose customer" className="absolute bottom-4 right-4 hidden max-w-[calc(100%-20rem)] flex-wrap justify-end gap-1 rounded-full border bg-card/90 p-1 shadow-sm backdrop-blur-sm lg:flex">
            {ordered.slice(0, 5).map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={l.id === sel?.id} onClick={() => setPicked(l.id)}
                className={cn("min-h-9 rounded-full px-3 text-xs font-semibold", l.id === sel?.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                {l.first_name}{l.last_name ? ` ${l.last_name[0]}.` : ""}{!l.vehicle_id && <span className="sr-only"> (no vehicle)</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      {!sel ? <p className="p-5 text-sm text-muted-foreground">When a customer is assigned to you, their vehicle appears here.</p> : (
        <div className="space-y-4 p-4 lg:hidden">
          <div className="sm:hidden"><SpotDetails sel={sel} veh={veh ?? null} dealershipId={dealershipId} /></div>
          {leads.length > 1 && (
            <div role="radiogroup" aria-label="Choose customer" className="flex flex-wrap gap-2">
              {ordered.slice(0, 6).map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={l.id === sel.id} onClick={() => setPicked(l.id)}
                  className={cn("min-h-11 rounded-full border px-4 text-sm", l.id === sel.id ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}>
                  {customerName(l)}{!l.vehicle_id && <span className="sr-only"> (no vehicle)</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function SpotDetails({ sel, veh, dealershipId }: { sel: Lead; veh: { id: string } | null; dealershipId: string }) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Customer</p>
        <p className="text-base font-bold">{customerName(sel)}</p>
        <p className="text-xs capitalize text-muted-foreground">{sel.status.replace(/_/g, " ")} · {sel.source.replace(/_/g, " ")} · since {new Date(sel.created_at).toLocaleDateString([], { month: "short", day: "numeric" })}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" className="min-h-11 flex-1"><Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: sel.id }}><MessageSquare className="size-4" /> Open lead</Link></Button>
        {veh && <Button asChild size="sm" variant="outline" className="min-h-11 flex-1"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: veh.id }}><Car className="size-4" /> Vehicle</Link></Button>}
      </div>
    </div>
  );
}
