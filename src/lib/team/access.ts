import type { DealershipRole } from '../modules';

/** Presentation eligibility only; update_team_member independently enforces this in Postgres. */
export function canManageTeamMember(roles: readonly string[], actorId: string, member: {user_id:string; role:DealershipRole}) {
  return actorId !== member.user_id && (roles.includes('owner') || (roles.includes('sales_manager') && member.role !== 'owner'));
}
export function assignableTeamRoles(roles: readonly string[]): DealershipRole[] {
  if (roles.includes('owner')) return ['owner','sales_manager','consultant','inventory_staff'];
  if (roles.includes('sales_manager')) return ['sales_manager','consultant','inventory_staff'];
  return [];
}