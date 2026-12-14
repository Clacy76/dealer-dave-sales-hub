import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import type { DealershipSearchKind, DirectoryResult } from "./directory";

export type SalesListSearch = { view?: string; q?: string; stage?: string; rep?: string };
export function parseSalesListSearch(raw: Record<string, unknown>): SalesListSearch {
  return Object.fromEntries(["view", "q", "stage", "rep"].flatMap((key) =>
    typeof raw[key] === "string" ? [[key, raw[key]]] : []));
}

export type SalesListSession = {
  view: "leads" | "find";
  q: string; stage: string; rep: string;
  keyword: string; location: string; kind: DealershipSearchKind;
  results: DirectoryResult[] | null;
};
const empty: SalesListSession = {
  view: "leads", q: "", stage: "", rep: "", keyword: "", location: "", kind: "all", results: null,
};
export const salesListSessionKey = (userId: string, role: string) => ["sales-list-session", userId, role] as const;

/** Navigation-only cache, scoped to the authorized principal and cleared by existing sign-out/identity handling. */
export function useSalesListSession(userId: string, role: string) {
  const client = useQueryClient();
  const queryKey = salesListSessionKey(userId, role);
  useQuery({ queryKey, queryFn: () => empty, enabled: false, gcTime: Infinity, staleTime: Infinity });
  const subscribe = useCallback((notify: () => void) => client.getQueryCache().subscribe(notify), [client]);
  const read = useCallback(() => client.getQueryData<SalesListSession>(salesListSessionKey(userId, role)) ?? empty, [client, userId, role]);
  const state = useSyncExternalStore(subscribe, read, () => empty);
  const set = (patch: Partial<SalesListSession>) => client.setQueryData<SalesListSession>(queryKey,
    (previous) => ({ ...(previous ?? empty), ...patch }));
  return { state, set };
}