import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Switch } from "@/components/ui/switch";
import { setCustomerDisplay } from "@/lib/inventory/customer-display.functions";
import { customerDisplayBlocker } from "@/lib/inventory/customer-display";

type V = { id: string; status: string; missing_since: string | null; public_visible: boolean };

/** Owner-only switch; server re-verifies owner + tenant. Others see read-only state. */
export function CustomerDisplayControl({ dealershipId, vehicle, canChange, onSaved }: { dealershipId: string; vehicle: V; canChange: boolean; onSaved: () => void }) {
  const save = useServerFn(setCustomerDisplay);
  const [busy, setBusy] = useState(false);
  const on = vehicle.public_visible;
  const blocker = customerDisplayBlocker(vehicle, true);
  const toggle = async (next: boolean) => {
    setBusy(true);
    try { await save({ data: { dealershipId, vehicleId: vehicle.id, visible: next } }); toast.success(next ? "Shown to customers" : "Hidden from customers"); onSaved(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  };
  return (
    <section id="customer-display" aria-labelledby="customer-display-title" className="mb-6 flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="max-w-xl">
        <h2 id="customer-display-title" className="font-semibold">Show to customers</h2>
        <p className="text-muted-foreground">{on ? "Price and approved photos appear on this car's customer QR page and in D.A.I.V.E. inventory." : "Off: the customer QR page hides price and photos, and D.A.I.V.E. won't suggest this car."}</p>
        {!canChange && <p className="mt-1 text-xs text-muted-foreground">Only a dealership owner can change this.</p>}
        {canChange && !on && blocker && <p className="mt-1 text-xs text-muted-foreground">{blocker}</p>}
      </div>
      <Switch aria-label="Show to customers" checked={on} disabled={!canChange || busy || (!on && !!blocker)} onCheckedChange={toggle} />
    </section>
  );
}
