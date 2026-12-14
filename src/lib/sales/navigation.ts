type SalesNavItem = { to: string; label: string; badge?: string | undefined };
export const hasSalesNavigationAccess = (role: unknown) => role === "rep" || role === "manager";

/** Convenience only; SalesShell and database checks remain the access authority. */
export function withSalesCrmNav<T extends SalesNavItem>(nav: T[], role: unknown, verifiedPlatformAdmin = false): SalesNavItem[] {
  if ((!hasSalesNavigationAccess(role) && !verifiedPlatformAdmin) || nav.some((item) => item.label === "Sales CRM")) return nav;
  return [{ to: "/sales", label: "Sales CRM" }, ...nav.map((item) =>
    item.to === "/sales" ? { ...item, to: "/sales?view=leads" } : item)];
}