import {describe,it,expect} from 'vitest';
import {assignableTeamRoles,canManageTeamMember} from './access';
import {canOpenDealerPath} from '../workspace-access';
import {ROSTER_ROLES,parseRosterLines} from './roster';
describe('store administrator boundaries',()=>{
 it('existing sales_manager can manage other non-owner staff',()=>expect(canManageTeamMember(['sales_manager'],'a',{user_id:'b',role:'consultant'})).toBe(true));
 it('Admin cannot edit own membership',()=>expect(canManageTeamMember(['sales_manager'],'a',{user_id:'a',role:'sales_manager'})).toBe(false));
 it('Admin cannot manage an owner',()=>expect(canManageTeamMember(['sales_manager'],'a',{user_id:'b',role:'owner'})).toBe(false));
 it('Admin cannot assign owner or platform privilege',()=>{expect(assignableTeamRoles(['sales_manager'])).toEqual(['sales_manager','finance_manager','consultant','inventory_staff']);expect(assignableTeamRoles(['sales_manager'])).not.toContain('owner');expect(ROSTER_ROLES).not.toContain('owner');});
 it('owner retains non-self staff and ownership management',()=>{expect(canManageTeamMember(['owner'],'a',{user_id:'b',role:'owner'})).toBe(true);expect(assignableTeamRoles(['owner'])).toContain('owner');});
 it('platform role alone never confers store management',()=>{expect(assignableTeamRoles(['platform_admin'])).toEqual([]);expect(canManageTeamMember(['platform_admin'],'a',{user_id:'b',role:'consultant'})).toBe(false);});
 it('Admin retains store operational paths',()=>{for(const path of ['team','inventory','print','deals','settings','follow-up','marketing'])expect(canOpenDealerPath(['sales_manager'],'/d/x/'+path,'/d/x')).toBe(true);});
 it('Sales Manager cannot manage owner-level people or grant owner-level roles',()=>{
   for(const role of ['owner','general_manager','general_sales_manager'] as const){
     expect(canManageTeamMember(['sales_manager'],'a',{user_id:'b',role})).toBe(false);
     expect(assignableTeamRoles(['sales_manager'])).not.toContain(role);
   }
 });
 it('job title remains independent from permission',()=>{const rows=parseRosterLines(['Example Person | General Sales Manager | person@example.test | 214-555-1000']);expect(rows[0]?.job_title).toBe('General Sales Manager');expect(rows[0]?.role).toBe('consultant');});
});