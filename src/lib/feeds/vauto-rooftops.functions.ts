import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rooftopAuthorizationState, vautoRooftopSetupSchema } from "./vauto-rooftops";

async function isOwner(context: { supabase: any; userId: string }, dealershipId: string): Promise<boolean> {
  const { data } = await context.supabase.rpc("has_dealership_role", { _user_id: context.userId, _dealership_id: dealershipId, _roles: ["owner"] });
  return data === true;
}

export const prepareVAutoRooftop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(d => vautoRooftopSetupSchema.parse(d))
  .handler(async ({ data, context }) => {
    if (!await isOwner(context, data.dealershipId)) throw new Error("Only this store's owner can prepare its vAuto authorization");
    const { data: dealer, error } = await context.supabase.from("dealerships").select("id,name").eq("id", data.dealershipId).single();
    if (error || !dealer) throw new Error("Select an existing dealership record for this rooftop");
    const state = rooftopAuthorizationState(data);
    const { data: event, error: saveError } = await context.supabase.from("audit_events").insert({
      dealership_id: data.dealershipId, actor_id: context.userId, action: "vauto.rooftop_prepared",
      entity: "dealership", entity_id: data.dealershipId,
      details: { version: "2026-11-12.v1", setup: data, ...state, legacy_csv_used: false, credentials_included: false },
    }).select("id,created_at").single();
    if (saveError || !event) throw new Error("Rooftop preparation was not saved");
    return { ...event, ...state };
  });

const idsSchema = z.object({ dealershipIds: z.array(z.string().uuid()).max(12) });
const eventSchema = z.object({ id: z.string().uuid(), dealership_id: z.string().uuid(), created_at: z.string(), details: z.object({ setup: vautoRooftopSetupSchema }) });
export const getVAutoRooftopSetups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(d => idsSchema.parse(d))
  .handler(async ({ data, context }) => {
    const unique = [...new Set(data.dealershipIds)];
    const ownership = await Promise.all(unique.map(async id => ({ id, owner: await isOwner(context, id) })));
    const allowed = ownership.filter(x => x.owner).map(x => x.id);
    if (!allowed.length) return [];
    const { data: events, error } = await context.supabase.from("audit_events").select("id,dealership_id,created_at,details")
      .in("dealership_id", allowed).eq("action", "vauto.rooftop_prepared").order("created_at", { ascending: false }).limit(60);
    if (error) throw new Error("Rooftop preparation status is unavailable");
    return z.array(eventSchema).parse(events ?? []).map(e => ({ id: e.id, dealershipId: e.dealership_id, createdAt: e.created_at, setup: e.details.setup, ...rooftopAuthorizationState(e.details.setup) }));
  });
