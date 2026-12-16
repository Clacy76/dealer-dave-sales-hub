import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useWorkspace } from "./use-workspace";
import { allowedViewpoints, clearViewpoint, readViewpoint, resolveViewpoint, subscribeViewpoint, viewpointDestination, writeViewpoint, type Viewpoint } from "./workspace-viewpoint";

/**
 * The person's explicit viewpoint at this dealership for this tab, checked against their live roles.
 * Nothing is decided while roles are still loading, so sign-in hydration and a slow membership load never change it;
 * once roles are known, a saved choice they no longer authorize is forgotten.
 */
export function useViewpoint(dealershipId: string) {
  const ws = useWorkspace(dealershipId);
  const uid = (ws.user as { id?: string } | undefined)?.id ?? "";
  const known = (ws as { ready?: boolean }).ready ?? !ws.loading;
  const stored = useSyncExternalStore(subscribeViewpoint, () => readViewpoint(uid, dealershipId), () => null);
  const allowed = allowedViewpoints(ws.roles, ws.platformAdmin);
  const allowedKey = allowed.join(",");
  useEffect(() => { if (known && stored && !allowedKey.split(",").includes(stored)) clearViewpoint(uid, dealershipId); }, [known, stored, allowedKey, uid, dealershipId]);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const select = useCallback((v: Viewpoint, href?: string) => {
    if (!known || !allowedKey.split(",").includes(v)) return false;
    writeViewpoint(uid, dealershipId, v);
    const to = href ?? viewpointDestination(v, pathname, dealershipId);
    if (to && to !== pathname) void navigate({ href: to });
    return true;
  }, [known, allowedKey, uid, dealershipId, pathname, navigate]);
  return { ...ws, viewpoint: known ? resolveViewpoint(stored, allowed) : null, viewpoints: allowed, selectViewpoint: select };
}
