import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { customerDisplayBlocker } from "./customer-display";

const UUID = /^[0-9a-f-]{36}$/i;

/** Owner-only: show or hide one vehicle's price/photos on its customer QR page. Runs as the user under RLS; only public_visible changes. */
export const setCustomerDisplay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { dealershipId: string; vehicleId: string; visible: boolean }) => {
    if (!UUID.test(d.dealershipId) || !UUID.test(d.vehicleId) || typeof d.visible !== "boolean") throw new Error("Invalid request");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: owner, error: roleErr } = await supabase.rpc("has_dealership_role", { _user_id: userId, _dealership_id: data.dealershipId, _roles: ["owner"] });
    if (roleErr || owner !== true) throw new Error("Only a dealership owner can change customer display.");
    const { data: v, error } = await supabase.from("vehicles").select("id, dealership_id, status, missing_since, public_visible").eq("id", data.vehicleId).eq("dealership_id", data.dealershipId).maybeSingle();
    if (error || !v) throw new Error("Vehicle not found.");
    const blocker = customerDisplayBlocker(v, data.visible);
    if (blocker) throw new Error(blocker);
    if (v.public_visible === data.visible) return { visible: v.public_visible };
    const { data: upd, error: uErr } = await supabase.from("vehicles").update({ public_visible: data.visible }).eq("id", v.id).eq("dealership_id", data.dealershipId).select("public_visible").maybeSingle();
    if (uErr || !upd) throw new Error("Customer display could not be saved.");
    await supabase.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: userId, action: data.visible ? "vehicle.customer_display_on" : "vehicle.customer_display_off", entity: "vehicle", entity_id: v.id, details: { public_visible: data.visible } });
    return { visible: upd.public_visible };
  });
