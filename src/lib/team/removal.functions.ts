import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const removalSchema = z.object({
  dealershipId: z.string().uuid(),
  userId: z.string().uuid(),
  confirmed: z.literal(true),
});

const resultSchema = z.object({
  alreadyRemoved: z.boolean(), clients: z.number(), conversations: z.number(),
  memberships: z.number(), cards: z.number(), invitations: z.number(),
  tasksRetained: z.number(), appointmentsRetained: z.number(),
});

export const removeTeamProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => removalSchema.parse(input))
  .handler(async ({ data, context }) => {
    // The atomic RPC rechecks current tenant authority, self/owner protections
    // and writes the audit in the same transaction. No global account deletion.
    const { data: result, error } = await context.supabase.rpc("remove_team_profile", {
      _dealership_id: data.dealershipId, _user_id: data.userId,
    });
    if (error) throw new Error(error.message);
    return resultSchema.parse(result);
  });