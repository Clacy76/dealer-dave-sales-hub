import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedShopper } from "@/lib/consumer/qr-entry.server";
import { GARAGE_NOTE_MAX, GARAGE_TOKEN, garageError } from "./garage";
import { listGarage } from "./garage.server";

const token = z.string().regex(GARAGE_TOKEN);
const fail = (message: string | undefined, fallback: string): never => { throw new Error(garageError(message, fallback)); };

/** Verified shopper only: their own saved cars. With a store's link code, only the cars saved at that store. */
export const garageList = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ store: token.nullable() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    await requireVerifiedShopper(context.supabase);
    try { return await listGarage(context.supabase, data.store); }
    catch (e) { return fail(e instanceof Error ? e.message : undefined, "Your garage could not be loaded. Please try again."); }
  });

/** Verified shopper only: save one car by its public link code. Saving the same car again keeps one card. */
export const garageSave = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token }).strict().parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    await requireVerifiedShopper(context.supabase);
    const r = await context.supabase.rpc("garage_save", { _token: data.token });
    if (r.error || !r.data) return fail(r.error?.message, "This car could not be saved. Please try again.");
    const o = r.data as Record<string, unknown>;
    return { id: String(o["id"]), created: o["created"] === true };
  });

export const garageNote = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), note: z.string().max(GARAGE_NOTE_MAX + 200) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    await requireVerifiedShopper(context.supabase);
    const r = await context.supabase.rpc("garage_note", { _id: data.id, _note: data.note });
    if (r.error) return fail(r.error.message, "Your note could not be saved. Please try again.");
    return { ok: true };
  });

export const garageRemove = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    await requireVerifiedShopper(context.supabase);
    const r = await context.supabase.rpc("garage_remove", { _id: data.id });
    if (r.error) return fail(r.error.message, "This car could not be removed. Please try again.");
    return { ok: true };
  });
