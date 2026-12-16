import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth";
import { dealershipQuery, myMembershipsQuery, rolesFor } from "./queries";
import { platformWorkspaceAccess } from "@/lib/admin/workspace-access.functions";

export function useWorkspace(dealershipId: string) {
  const { user } = useAuth();
  const memberships = useQuery(myMembershipsQuery(user!.id));
  const dealership = useQuery(dealershipQuery(dealershipId));
  const roles = rolesFor(memberships.data ?? [], dealershipId);
  // A dealership workspace is normally opened through a verified membership. Only when
  // this user has no membership in this dealership does the server re-check whether they
  // are a platform administrator with a two-step session; staff never send that request.
  const needsPlatformCheck = memberships.isSuccess && roles.length === 0;
  const platform = useQuery({
    queryKey: ["platform-workspace-access", user!.id],
    queryFn: () => platformWorkspaceAccess(),
    enabled: !!user && needsPlatformCheck,
    staleTime: 5 * 60 * 1000,
  });
  return {
    user: user!,
    roles,
    dealership: dealership.data,
    loading: memberships.isLoading || dealership.isLoading || (needsPlatformCheck && platform.isPending),
    /** Live roles are known: memberships loaded successfully and, where needed, the platform check answered. */
    ready: memberships.isSuccess && !dealership.isLoading && (!needsPlatformCheck || platform.isSuccess),
    platformAdmin: needsPlatformCheck && platform.data?.allowed === true,
    platformReason: needsPlatformCheck ? platform.data?.reason ?? null : null,
  };
}
