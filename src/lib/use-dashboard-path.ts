import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth";
import { myMembershipsQuery, isPlatformAdminQuery } from "./queries";
import { dashboardPath, workspaceKey } from "./dashboard-navigation";

export function useDashboardPath() {
  const { user } = useAuth();
  const memberships = useQuery({ ...myMembershipsQuery(user?.id ?? ""), enabled: !!user });
  const admin = useQuery({ ...isPlatformAdminQuery(user?.id ?? ""), enabled: !!user });
  let preferred: string | null = null;
  try { if (user) preferred = localStorage.getItem(workspaceKey(user.id)); } catch { /* storage unavailable */ }
  return { path: dashboardPath(memberships.data ?? [], preferred, admin.data), ready: !!user && memberships.isSuccess && admin.isSuccess, error: memberships.error };
}