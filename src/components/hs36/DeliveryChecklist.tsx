import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, PackageCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel } from "@/components/dashboard/CollapsiblePanel";
import { Hs36GiftButton, Hs36Status } from "./Hs36Gift";

/** Sold-deal delivery checklist. Every item reflects a real record; nothing is ticked by hand here. */
export function DeliveryChecklist({ dealershipId, dealId, customerId }: { dealershipId: string; dealId: string; customerId: string }) {
  const q = useQuery({ queryKey: ["delivery", dealId], queryFn: async () => {
    const [deal, appt, inv, cons] = await Promise.all([
      supabase.from("deals").select("approved_pencil_id").eq("id", dealId).single(),
      supabase.from("appointments").select("id").eq("customer_id", customerId).eq("kind", "delivery").limit(1),
      supabase.from("hs36_invitations").select("status, expires_at").eq("customer_id", customerId).order("created_at", { ascending: false }).limit(1),
      supabase.from("followup_consents").select("channel, status").eq("customer_id", customerId).order("created_at", { ascending: false }),
    ]);
    return { approved: !!deal.data?.approved_pencil_id, delivery: !!appt.data?.length, inv: inv.data?.[0] ?? null, consent: !!cons.data?.length };
  } });
  const d = q.data;
  const items = d ? [
    ["Manager-approved pencil on file", d.approved],
    ["Delivery appointment recorded", d.delivery],
    ["Contact preferences recorded", d.consent],
  ] as const : [];
  return (
    <div className="my-4">
      <CollapsiblePanel id="delivery-checklist" title="Delivery checklist" icon={<PackageCheck className="size-4" />} tone="green" summary={d ? `${items.filter(([, ok]) => ok).length + (d.inv?.status === "accepted" ? 1 : 0)}/${items.length + 1} done` : "Loading…"}>
        <ul className="space-y-2 text-sm">
          {items.map(([l, ok]) => <li key={l} className="flex items-center gap-2">{ok ? <CheckCircle2 className="size-4 text-kpi-green" /> : <Circle className="size-4 text-muted-foreground" />}{l}</li>)}
          <li className="flex flex-wrap items-center gap-2 rounded-xl border bg-gradient-to-r from-primary/10 to-accent/10 p-3">
            {d?.inv?.status === "accepted" ? <CheckCircle2 className="size-4 text-kpi-green" /> : <Circle className="size-4 text-muted-foreground" />}
            <span className="font-semibold">Offer HarborShield ThreeSixty</span>{d?.inv && <Hs36Status s={d.inv.status} expiresAt={d.inv.expires_at} />}
            <span className="ml-auto"><Hs36GiftButton dealershipId={dealershipId} customerId={customerId} dealId={dealId} size="sm" /></span>
          </li>
        </ul>
      </CollapsiblePanel>
    </div>
  );
}
