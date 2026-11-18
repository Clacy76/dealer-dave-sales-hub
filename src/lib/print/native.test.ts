import {describe,it,expect} from 'vitest';
import {mappedTarget,productionReady} from './model';
const dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9';
const c={allowed_origin:'https://newlook.dealeriq.co',external_dealer_id:dealer,path_pattern:'/v/{vehicle_id}'};
const token='c5761bd641c54a8c';
const url=c.allowed_origin+'/v/'+token;
describe('authorized HiLine native print links',()=>{
 it('recognizes the exact canonical active-token-shaped URL',()=>expect(mappedTarget(c,token,url)).toBe(true));
 it('rejects another host',()=>expect(mappedTarget({...c,allowed_origin:'https://other.example.com'},token,url.replace(c.allowed_origin,'https://other.example.com'))).toBe(false));
 it('does not enable other dealers',()=>expect(mappedTarget({...c,external_dealer_id:'another-dealer'},token,url)).toBe(false));
 it('rejects a different token URL',()=>expect(mappedTarget(c,token,url+'a')).toBe(false));
 it('still requires verified tenant-scoped mappings',()=>{const d={dealership_id:dealer,external_dealer_id:dealer,external_vehicle_id:token,destination_url:url,status:'verified',verified_at:'2026-11-18'};expect(productionReady(c,d,dealer)).toBe(true);expect(productionReady(c,{...d,status:'pending'},dealer)).toBe(false);expect(productionReady(c,d,'other')).toBe(false);});
});