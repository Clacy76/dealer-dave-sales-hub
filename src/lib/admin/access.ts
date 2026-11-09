export type AdminPrincipal = { verifiedPlatformRole: boolean; aal: string | null };
export function assertCorporateAccess(principal: AdminPrincipal, production: boolean) {
  if (!principal.verifiedPlatformRole) throw new Error("Platform administrator role required");
  if (production && principal.aal !== "aal2") throw new Error("Multi-factor authentication required");
}
export function assertAdminMutationAllowed() {
  throw new Error("Privileged changes are blocked pending isolated database validation, MFA and audit enforcement.");
}
export function delegatedAccess(roles: string[], action: "billing" | "owner_grant" | "staff_operations", sameTenant: boolean) {
  if (!sameTenant) return false;
  if (action === "billing" || action === "owner_grant") return roles.includes("owner");
  return roles.includes("owner") || roles.includes("sales_manager");
}