import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedShopper } from "@/lib/consumer/qr-entry.server";
import { garageError } from "./garage";
import { EXPORT_CHALLENGE, EXPORT_MAX, EXPORT_STATE, harborCallbackUrl, harborStartUrl } from "./export";
import { harborShieldOrigin } from "./export.server";

/** Where "Send to HarborShield 360" opens, or nothing when the destination is not configured. Carries no shopper data. */
export const garageExportDestination = createServerFn({ method: "GET" }).handler(async () => {
  const origin = harborShieldOrigin();
  return origin ? { start: harborStartUrl(origin), host: new URL(origin).host } : { start: null, host: null };
});

/** Verified shopper agrees: the database checks ownership and returns a one-time code, and the return address is built only from server configuration. */
export const garageConnectApprove = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ state: z.string().regex(EXPORT_STATE), challenge: z.string().regex(EXPORT_CHALLENGE), items: z.array(z.string().uuid()).min(1).max(EXPORT_MAX), includeNotes: z.boolean() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    const origin = harborShieldOrigin();
    if (!origin) throw new Error("Sending to HarborShield 360 is not available yet.");
    await requireVerifiedShopper(context.supabase);
    const r = await context.supabase.rpc("garage_export_authorize", { _challenge: data.challenge, _items: data.items, _include_notes: data.includeNotes });
    const redirect = !r.error && typeof r.data === "string" ? harborCallbackUrl(origin, data.state, { code: r.data }) : null;
    if (!redirect) throw new Error(garageError(r.error?.message, "That didn't work. Please try again."));
    return { redirect };
  });

/** Cancel: back to the configured address with a refusal and the caller's own state, nothing else. No sign-in needed and nothing is recorded. */
export const garageConnectCancel = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ state: z.string().max(300) }).strict().parse(d))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const origin = harborShieldOrigin();
    return { redirect: origin ? harborCallbackUrl(origin, data.state, { error: "access_denied" }) : null };
  });
