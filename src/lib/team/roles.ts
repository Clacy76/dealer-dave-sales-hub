import type { DealershipRole } from "@/lib/modules";

/**
 * Dealership role capability groups, from the owner's layout on 2026-12-10.
 *
 *   owner-level   : Owner, General Manager, General Sales Manager
 *   manager-level : owner-level + Sales Manager, Finance Manager
 *   staff-level   : manager-level + Inventory / Printing
 *   member        : every dealership role, including Sales Consultant
 *
 * These mirror public.dealership_role_group() in Postgres, which is what the
 * database policies actually enforce. This module only drives presentation and
 * client-side hints; it never grants access on its own.
 */
export const OWNER_LEVEL_ROLES = ["owner", "general_manager", "general_sales_manager"] as const;
export const MANAGER_LEVEL_ROLES = [...OWNER_LEVEL_ROLES, "sales_manager", "finance_manager"] as const;
export const STAFF_LEVEL_ROLES = [...MANAGER_LEVEL_ROLES, "inventory_staff"] as const;
export const MEMBER_ROLES = [...STAFF_LEVEL_ROLES, "consultant"] as const;

/** Every dealership role, in seniority order for pickers and labels. */
export const DEALERSHIP_ROLE_ORDER = [
  "owner",
  "general_manager",
  "general_sales_manager",
  "sales_manager",
  "finance_manager",
  "consultant",
  "inventory_staff",
] as const satisfies readonly DealershipRole[];

/**
 * Roles a manager-level actor may hand out. Owner-level access stays with
 * owner-level people, and direct onboarding / roster import refuse it too.
 */
export const NON_OWNER_LEVEL_ROLES = ["sales_manager", "finance_manager", "consultant", "inventory_staff"] as const;

/**
 * Manager-level plus Sales Consultant: the set allowed to open the assistant
 * attention panel, the executive assistant and the Sales Tower people list.
 * Inventory / Printing stays out, exactly as before the named roles existed.
 */
export const MANAGER_OR_CONSULTANT_ROLES = [...MANAGER_LEVEL_ROLES, "consultant"] as const;

const inGroup = (roles: readonly string[], group: readonly string[]) => roles.some((role) => group.includes(role));

/** Owner, General Manager or General Sales Manager. */
export const isDealerOwner = (roles: readonly string[]) => inGroup(roles, OWNER_LEVEL_ROLES);
/** Owner-level, Sales Manager or Finance Manager. */
export const isDealerManager = (roles: readonly string[]) => inGroup(roles, MANAGER_LEVEL_ROLES);
/** Manager-level or Inventory / Printing. */
export const isDealerStaff = (roles: readonly string[]) => inGroup(roles, STAFF_LEVEL_ROLES);
/** Any active dealership team member. */
export const isDealerMember = (roles: readonly string[]) => inGroup(roles, MEMBER_ROLES);
/** Manager-level or Sales Consultant. */
export const isManagerOrConsultant = (roles: readonly string[]) => inGroup(roles, MANAGER_OR_CONSULTANT_ROLES);
