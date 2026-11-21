import {describe,it,expect} from 'vitest';
import {trustedWebsiteMessage,websiteVin,HILINE_WEBSITE_ORIGIN,HILINE_EMBED_DEALER} from './website-embed';
const d={type:'dealeriq:website-context',dealer:HILINE_EMBED_DEALER,vin:'W1KZF8EB9NB044255'};
describe('HiLine website scope',()=>{
 it('accepts the exact official https origin',()=>expect(trustedWebsiteMessage(HILINE_WEBSITE_ORIGIN,d)).toEqual({vin:d.vin}));
 it('rejects lookalike hosts and alternate origins',()=>{for(const o of ['https://www.hilinemotorsinc.com.evil.test','http://www.hilinemotorsinc.com','https://hilinemotorsinc.com','null'])expect(trustedWebsiteMessage(o,d)).toBeNull();});
 it('rejects another dealer',()=>expect(trustedWebsiteMessage(HILINE_WEBSITE_ORIGIN,{...d,dealer:'other'})).toBeNull());
 it('never derives context from stock/provider IDs',()=>{expect(websiteVin('1618145')).toBeNull();expect(websiteVin('044255')).toBeNull();});
 it('rejects malformed VIN and does not strip internal characters',()=>{expect(websiteVin('W1KZF8EB9NB04425I')).toBeNull();expect(websiteVin('W1K ZF8EB9NB044255')).toBeNull();});
 it('allows general store chat with no VIN',()=>expect(trustedWebsiteMessage(HILINE_WEBSITE_ORIGIN,{...d,vin:null})).toEqual({vin:null}));
});import {websiteEntry,embedForOrigin,websiteEmbed} from './website-embed';
describe('reusable website embeds',()=>{
  it('Hi Line remains the only reviewed embed',()=>{expect(websiteEmbed('hiline')?.dealer).toBe('18e41ad9-fe06-407b-9533-d02c7c1830b9');expect(embedForOrigin('https://evil.example')).toBeNull();});
  it('only an explicit website marker counts as website',()=>{expect(websiteEntry('website')).toBe('website');expect(websiteEntry(undefined)).toBe('qr');expect(websiteEntry('x')).toBe('qr');});
});
