import { afterEach, expect, it, vi } from 'vitest';
import { vinSpecifications } from './vpic.server';
const vin='3GCUYEED9KG199745';
afterEach(()=>vi.unstubAllGlobals());
it('fixed-host read-only refresh prevents arbitrary retrieval and follows no redirects',async()=>{
 const fetcher=vi.fn(async()=>new Response('{}',{status:302,headers:{location:'https://other.invalid'}}));vi.stubGlobal('fetch',fetcher);expect(await vinSpecifications(vin)).toBeNull();expect(fetcher).toHaveBeenCalledWith(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`,expect.objectContaining({redirect:'manual'}));expect(fetcher).toHaveBeenCalledOnce();
});
it('refuses oversized received bodies',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response('a'.repeat(200001))));expect(await vinSpecifications(vin)).toBeNull();});
it('unavailable and malformed provider is honest null',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>{throw new Error('unavailable');}));expect(await vinSpecifications(vin)).toBeNull();vi.stubGlobal('fetch',vi.fn(async()=>new Response('{')));expect(await vinSpecifications(vin)).toBeNull();});
it('invalid VIN never reaches network',async()=>{const f=vi.fn();vi.stubGlobal('fetch',f);expect(await vinSpecifications('1HGCM82633A004353')).toBeNull();expect(f).not.toHaveBeenCalled();});
it('empty result is unavailable, not an invented model',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response('{"Results":[]}')));expect(await vinSpecifications(vin)).toBeNull();});
