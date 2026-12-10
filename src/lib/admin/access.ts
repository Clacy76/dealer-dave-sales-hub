import { isDealerManager, isDealerOwner } from "@/lib/team/roles";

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
  if (action === "billing" || action === "owner_grant") return isDealerOwner(roles);
  return isDealerManager(roles);
}
/** Short ID typed to confirm a dealership deletion; distinguishes duplicate names. Must match the database RPC (left(id,8)). */
export const dealershipConfirmCode = (id: string) => id.slice(0, 8);
export function deleteConfirmationValid(id: string, typed: string) {
  return typed.trim().toLowerCase() === dealershipConfirmCode(id).toLowerCase() && typed.trim().length === 8;
}
export const restoreConfirmationValid = (typed: string) => typed.trim() === "RESTORE";
