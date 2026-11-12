import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canUseExecutive } from "./access";
import { resolveExecutiveTool } from "./executive";

/** Read-only tool boundary. No provider, service role, outbound or customer writes. */
export const executiveRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ dealershipId: z.string().uuid(), message: z.string().trim().min(1).max(2000), dayStart: z.string().datetime(), dayEnd: z.string().datetime() }).parse(i))
  .handler(async ({ data, context }) => {
    const { readExecutiveData } = await import("./executive-data.server");
    return readExecutiveData(context.supabase, context.userId, data);
  });
