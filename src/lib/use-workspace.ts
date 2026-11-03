import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth";
import { dealershipQuery, myMembershipsQuery, rolesFor } from "./queries";

export function useWorkspace(dealershipId: string) {
  const { user } = useAuth();
  const memberships = useQuery(myMembershipsQuery(user!.id));
  const dealership = useQuery(dealershipQuery(dealershipId));
  const roles = rolesFor(memberships.data ?? [], dealershipId);
  return {
    user: user!,
    roles,
    dealership: dealership.data,
    loading: memberships.isLoading || dealership.isLoading,
  };
}
