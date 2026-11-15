import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEALERSYNC_PHOTO_RIGHTS, HILINE_PHOTO_DEALERSHIP } from "./photo-csv";
import { PHOTO_TRANSFER_LIMITS } from "./photo-transfer";

/** Read-only authenticated readiness, never downloads sources or writes photos/vehicles. */
export const getOwnerPhotoTransferStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ dealershipId: z.literal(HILINE_PHOTO_DEALERSHIP) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: owner, error } = await context.supabase.rpc("has_dealership_role", { _user_id: context.userId, _dealership_id: data.dealershipId, _roles: ["owner"] });
    if (error || !owner) throw new Error("Verified HiLine owner access required.");
    const { count, error: failure } = await context.supabase.from("vehicle_photos").select("id", { count: "exact", head: true }).eq("dealership_id", data.dealershipId);
    if (failure) throw new Error("Photo status could not be checked.");
    return { owner: "ASSIGNED" as const, photoRows: count ?? 0, state: "BLOCKED" as const, providerRightsVerified: true, providerRights: DEALERSYNC_PHOTO_RIGHTS, protectedRetrievalVerified: false, durableReceiptsReady: false, limits: PHOTO_TRANSFER_LIMITS };
  });