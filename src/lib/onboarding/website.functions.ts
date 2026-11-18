import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const lookupDealerWebsite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(data => z.object({ website: z.string().trim().min(1).max(2000) }).strict().parse(data))
  .handler(async ({ data }) => {
    try {
      const [{ fetchWebsite, pinnedTransport }, { extractDealers }] = await Promise.all([import("./website-fetch.server"), import("./website")]);
      const page = await fetchWebsite(data.website, pinnedTransport);
      return { ok: true as const, source: page.source, candidates: extractDealers(page.html, page.source) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "Website unavailable. Enter details manually." };
    }
  });