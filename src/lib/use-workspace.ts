import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth";
import { dealershipQuery, myMembershipsQuery, rolesFor } from "./queries";
import { platformWorkspaceAccess } from "@/lib/admin/workspace-access.functions";

export function useWorkspace(dealershipId: string) {
  const { user } = useAuth();
  const memberships = useQuery(myMembershipsQuery(user!.id));
  const dealership = useQuery(dealershipQuery(dealershipId));
  const mine = (memberships.data ?? []).filter((m) => m.dealership_id === dealershipId);
  // Owner access that exists only because this person is a platform administrator is honoured by the
  // database solely in a two-step session, so it is re-checked here like any other administrator entry.
  const viaPlatformOnly = mine.length > 0 && mine.every((m) => m.platform_granted === true);
  const memberRoles = rolesFor(memberships.data ?? [], dealershipId);
  // A dealership workspace is normally opened through a verified membership. Only when
  // this user has no membership in this dealership does the server re-check whether they
  // are a platform administrator with a two-step session; staff never send that request.
  const needsPlatformCheck = memberships.isSuccess && (memberRoles.length === 0 || viaPlatformOnly);
  const platform = useQuery({
    queryKey: ["platform-workspace-access", user!.id],
    queryFn: () => platformWorkspaceAccess(),
    enabled: !!user && needsPlatformCheck,
    staleTime: 5 * 60 * 1000,
  });
  const roles = viaPlatformOnly && platform.data?.allowed !== true ? [] : memberRoles;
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
