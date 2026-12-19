import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { CompanyType, DealershipSearchKind, DirectoryResult } from "./directory";
import { EMPTY_PARTNER_FILTERS, type PartnerFilters } from "./partners";

export type SalesListSearch = { view?: string; q?: string; stage?: string; rep?: string };
export function parseSalesListSearch(raw: Record<string, unknown>): SalesListSearch {
  return Object.fromEntries(["view", "q", "stage", "rep"].flatMap((key) =>
    typeof raw[key] === "string" ? [[key, raw[key]]] : []));
}

export type SalesListSession = {
  view: "leads" | "find" | "partners";
  q: string; stage: string; rep: string;
  keyword: string; location: string; kind: DealershipSearchKind; companyType: CompanyType;
  results: DirectoryResult[] | null;
  partner: PartnerFilters;
};
const empty: SalesListSession = {
  view: "leads", q: "", stage: "", rep: "", keyword: "", location: "", kind: "all", companyType: "dealership", results: null, partner: EMPTY_PARTNER_FILTERS,
};
export const salesListSessionKey = (userId: string, role: string) => ["sales-list-session", userId, role] as const;

/** Navigation-only cache, scoped to the authorized principal and cleared by existing sign-out/identity handling. */
export function useSalesListSession(userId: string, role: string) {
  const client = useQueryClient();
  const queryKey = salesListSessionKey(userId, role);
  useEffect(() => {
    client.setQueryDefaults(salesListSessionKey(userId, role), { gcTime: Infinity, staleTime: Infinity });
    if (!client.getQueryData(salesListSessionKey(userId, role))) client.setQueryData(salesListSessionKey(userId, role), empty);
  }, [client, userId, role]);
  const subscribe = useCallback((notify: () => void) => client.getQueryCache().subscribe((event) => {
    const key = event.query.queryKey;
    if (event.type === "updated" && key[0] === "sales-list-session" && key[1] === userId && key[2] === role) notify();
  }), [client, userId, role]);
  const read = useCallback(() => client.getQueryData<SalesListSession>(salesListSessionKey(userId, role)) ?? empty, [client, userId, role]);
  const state = useSyncExternalStore(subscribe, read, () => empty);
  const set = (patch: Partial<SalesListSession>) => client.setQueryData<SalesListSession>(queryKey,
    (previous) => ({ ...(previous ?? empty), ...patch }));
  return { state, set };
}