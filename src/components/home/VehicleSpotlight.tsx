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

  return (
    <section aria-labelledby="spotlight-h" className="grid overflow-hidden rounded-xl border bg-card shadow-sm lg:grid-cols-[1.6fr_1fr]">
      <div className="relative aspect-[16/10] bg-muted lg:aspect-auto lg:min-h-[340px]">
        {url ? <img src={url} alt={title} className="size-full object-cover" /> : <img src={showroom} alt="" className="size-full object-cover opacity-60 grayscale-[40%]" />}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-background/95 via-background/60 to-transparent" />
        {!url && <span className="absolute left-4 top-4 inline-flex items-center gap-1 rounded-full border bg-card/85 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm"><ImageOff className="size-3.5" />{veh ? "No photo yet — showroom image" : "No vehicle selected — showroom image"}</span>}
        {synthetic && <span className="absolute right-4 top-4 rounded-full border bg-card/85 px-3 py-1 text-[11px] font-medium shadow-sm backdrop-blur-sm">Synthetic sample photo</span>}
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">Customer &amp; Vehicle Spotlight</p>
          <h2 id="spotlight-h" className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{title}</h2>
          {veh && <p className="mt-1 text-sm text-muted-foreground">{veh.stock_number ? `Stock ${veh.stock_number}` : ""}{veh.vin ? `${veh.stock_number ? " · " : ""}VIN …${veh.vin.slice(-6)}` : ""}{veh.status ? ` · ${veh.status.replace(/_/g, " ")}` : ""}</p>}
        </div>
      </div>
      {!sel ? <div className="p-6 text-sm text-muted-foreground">When a customer is assigned to you, their vehicle appears here.</div> : (
        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Customer</p>
            <p className="text-lg font-bold">{customerName(sel)}</p>
            <p className="text-sm capitalize text-muted-foreground">{sel.status.replace(/_/g, " ")} · from {sel.source.replace(/_/g, " ")} · since {new Date(sel.created_at).toLocaleDateString([], { month: "short", day: "numeric" })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="min-h-11"><Link to="/d/$dealershipId/conversations" params={{ dealershipId }}><MessageSquare className="size-4" /> View conversation</Link></Button>
            {veh && <Button asChild variant="outline" className="min-h-11"><Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId: veh.id }}><Car className="size-4" /> View vehicle</Link></Button>}
          </div>
          {leads.length > 1 && (
            <div className="lg:mt-auto">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Switch customer</p>
              <div role="radiogroup" aria-label="Choose customer" className="flex flex-wrap gap-2">
                {ordered.slice(0, 8).map((l) => (
                  <button key={l.id} type="button" role="radio" aria-checked={l.id === sel.id} onClick={() => setPicked(l.id)}
                    className={cn("min-h-11 shrink-0 rounded-full border px-4 text-sm", l.id === sel.id ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}>
                    {customerName(l)}{!l.vehicle_id && <span className="sr-only"> (no vehicle)</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
