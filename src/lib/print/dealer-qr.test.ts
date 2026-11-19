import {describe,expect,it} from 'vitest';
import {dealerQrDesign,printableOrigin,dealerQrUrl,PRODUCTION_ORIGIN} from './dealer-qr';
import {signErrors} from './signage';
describe('dealership Dave QR',()=>{
 it('uses the configured assistant name in the sign text',()=>{const d=dealerQrDesign('showroom','Hiline Motors','Ava');expect(d.headline).toBe('Scan to talk to Ava');expect(d.dealer).toBe('Hiline Motors');expect(signErrors(d)).toEqual([]);});
 it('default assistant preserves dealer identity and print safety',()=>{const d=dealerQrDesign('service','X','');expect(d.dealer).toBe('X');expect(signErrors(d)).toEqual([]);});
 it('never allows a preview or local link to be printed',()=>{expect(printableOrigin('https://id-preview--5255f90f.lovable.app')).toBeNull();expect(printableOrigin('http://newlook.dealeriq.co')).toBeNull();expect(printableOrigin('http://localhost:8080')).toBeNull();expect(printableOrigin('https://abc.lovableproject.com')).toBeNull();expect(printableOrigin(PRODUCTION_ORIGIN+'/')).toBe(PRODUCTION_ORIGIN);});
 it('builds the permanent dealer sign link',()=>expect(dealerQrUrl(PRODUCTION_ORIGIN,'a'.repeat(32))).toBe(`https://newlook.dealeriq.co/g/${'a'.repeat(32)}`));
});
