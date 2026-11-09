import type { QueryClient } from "@tanstack/react-query";

/** Clear permission-scoped browser data before exposing a different principal. */
export function clearCacheOnIdentityChange(client: QueryClient, previous: string | null, next: string | null) {
  if (previous === next) return;
  void client.cancelQueries();
  client.clear();
}