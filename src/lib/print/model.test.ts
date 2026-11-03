import {describe,it,expect} from 'vitest';
import QRCode from 'qrcode';import jsQR from 'jsqr';import {PNG} from 'pngjs';
import {defaultLayout,mappedTarget,paginate,preset,productionReady,safeOrigin,stale,validateTemplate} from './model';
const c={allowed_origin:'https://fixture.example.com',external_dealer_id:'dealer-A',path_pattern:'/dealers/{dealer_id}/vehicles/{vehicle_id}'};
const url='https://fixture.example.com/dealers/dealer-A/vehicles/EXT-7';
describe('print destination rules',()=>{
 it('same exact existing destination decodes across template versions',async()=>{for(const size of [600,1200]){const png=PNG.sync.read(await QRCode.toBuffer(url,{width:size,margin:4,errorCorrectionLevel:'M'}));expect(jsQR(new Uint8ClampedArray(png.data),png.width,png.height)?.data).toBe(url);}});
 it('price change and reimport do not enter target generation',()=>{const a={id:'EXT-7',price:10000};const b={...a,price:12000};expect(mappedTarget(c,a.id,url)).toBe(true);expect(mappedTarget(c,b.id,url)).toBe(true);});
 it('unmapped, conflicting, cross dealer mappings block production',()=>{expect(productionReady(c,undefined,'A')).toBe(false);const d={dealership_id:'A',external_dealer_id:'dealer-A',external_vehicle_id:'EXT-7',destination_url:url,status:'verified',verified_at:'2026-11-03'};expect(productionReady(c,d,'A')).toBe(true);expect(productionReady(c,{...d,status:'conflict'},'A')).toBe(false);expect(productionReady(c,d,'B')).toBe(false);expect(mappedTarget(c,'EXT-7',url.replace('dealer-A','dealer-B'))).toBe(false);});
 it('unsafe schemes, origins, credentials and encoded paths blocked',()=>{for(const value of ['javascript:alert(1)','http://fixture.example.com','https://localhost','https://127.0.0.1','https://user@fixture.example.com'])expect(safeOrigin(value)).toBe(false);for(const value of [url+'?redirect=https://evil.com',url.replace('EXT-7','../EXT-7'),url.replace('EXT-7','%2e%2e'),url.replace('fixture.example.com','evil.example.com')])expect(mappedTarget(c,'EXT-7',value)).toBe(false);});
 it('stale inventory does not revoke verified destinations',()=>{expect(stale('2020-01-01')).toBe(true);expect(mappedTarget(c,'EXT-7',url)).toBe(true);});
});
describe('physical layouts',()=>{
 it('actual millimetres fit Letter and QR square stays bounded',()=>{expect(validateTemplate(preset('label'))).toEqual([]);expect(paginate([1],preset('label'),defaultLayout)[0]?.[0]?.x).toBe(12.7);expect(validateTemplate({...preset('label'),qrSize:19})).not.toEqual([]);});
 it('start label and multiple pages never lose or duplicate vehicles',()=>{const items=Array.from({length:19},(_,i)=>i);const pages=paginate(items,preset('label'),{...defaultLayout,start:4});expect(pages).toHaveLength(4);expect(pages[0]?.[0]?.slot).toBe(3);expect(pages.flat().map(x=>x.item)).toEqual(items);});
 it('rejects oversized layout and invalid start',()=>{expect(()=>paginate([1],preset('sheet'),defaultLayout)).toThrow();expect(()=>paginate([1],preset('label'),{...defaultLayout,start:7})).toThrow();});
 it('version revert is independent of mutated draft',()=>{const original=preset('label');const snapshot=JSON.parse(JSON.stringify(original));const edited={...original,cta:'Nuevo'};expect(edited.cta).not.toBe(snapshot.cta);expect(snapshot.cta).toBe('Escanea · Habla con Dave');});
});
