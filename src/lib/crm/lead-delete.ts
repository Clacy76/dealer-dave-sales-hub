import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDealerManager } from "@/lib/team/roles";

/** Shows the delete controls only. The database decides: `lead_delete` / `lead_restore` / `lead_deleted_list` re-check the caller. */
export const canDeleteLeads = (roles: readonly string[], platformAdmin: boolean) => isDealerManager(roles) || platformAdmin;

export const deletedLeadsQuery = (dealershipId: string) => queryOptions({
  queryKey: ["deleted-leads", dealershipId],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("lead_deleted_list", { _dealership: dealershipId });
    if (error) throw new Error(leadDeleteError(error));
    return data ?? [];
  },
});

export function leadDeleteError(e: { code?: string; message?: string }) {
  if (e.code === "42501") return "Only a manager or administrator can do this. Nothing was changed.";
  if (e.code === "P0002") return "This lead was already deleted or restored. Refresh to see the current list.";
  return "That didn't go through. Nothing was changed; try again.";
}

export async function deleteLead(dealershipId: string, customerId: string, reason: string) {
  const { error } = await supabase.rpc("lead_delete", { _dealership: dealershipId, _customer: customerId, ...(reason.trim() ? { _reason: reason.trim() } : {}) });
  if (error) throw new Error(leadDeleteError(error));
}

export async function restoreLead(dealershipId: string, customerId: string) {
  const { error } = await supabase.rpc("lead_restore", { _dealership: dealershipId, _customer: customerId });
  if (error) throw new Error(leadDeleteError(error));
}
