import type { DealershipRole } from '../modules';
import { DEALERSHIP_ROLE_ORDER, NON_OWNER_LEVEL_ROLES, isDealerManager, isDealerOwner } from './roles';

/** Presentation eligibility only; update_team_member independently enforces this in Postgres. */
export function canManageTeamMember(roles: readonly string[], actorId: string, member: {user_id:string; role:DealershipRole}) {
  if (actorId === member.user_id) return false;
  if (isDealerOwner(roles)) return true;
  return isDealerManager(roles) && !isDealerOwner([member.role]);
}
export function assignableTeamRoles(roles: readonly string[]): DealershipRole[] {
  if (isDealerOwner(roles)) return [...DEALERSHIP_ROLE_ORDER];
  if (isDealerManager(roles)) return [...NON_OWNER_LEVEL_ROLES];
  return [];
}

/** Presentation only: the removal RPC protects all owner-level rows in Postgres. */
export function canRemoveTeamProfile(roles: readonly string[], actorId: string, userId: string, members: readonly { user_id: string; role: DealershipRole }[]) {
  return isDealerManager(roles) && actorId !== userId &&
    !members.some(m => m.user_id === userId && isDealerOwner([m.role]));
}