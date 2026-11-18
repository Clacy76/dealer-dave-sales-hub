import {describe,it,expect} from 'vitest';
import {allowedActions} from '@/lib/marketing/channels';
describe('daily social approval fallback',()=>{
 it('store posts require manager approval even with personal self approval',()=>expect(allowedActions({status:'submitted',scope:'official',author:true},{manager:false,repSelfApprovePersonal:true})).not.toContain('approve'));
 it('store managers may review submitted posts',()=>expect(allowedActions({status:'submitted',scope:'official',author:false},{manager:true,repSelfApprovePersonal:false})).toContain('approve'));
 it('drafts cannot be represented as published before approval',()=>expect(allowedActions({status:'draft',scope:'personal',author:true},{manager:false,repSelfApprovePersonal:false})).not.toContain('mark_published'));
 it('manual confirmation requires approved or scheduled state',()=>expect(allowedActions({status:'approved',scope:'personal',author:true},{manager:false,repSelfApprovePersonal:false})).toContain('mark_published'));
});