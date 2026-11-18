import {describe,it,expect} from 'vitest';
import {validateLiveUpgrade} from './assistant-live.server';
describe('assistant voice upgrade boundary',()=>{
 const request=(origin?:string)=>new Request('https://newlook.dealeriq.co/api/assistant-live',{headers:{Upgrade:'websocket',...(origin?{Origin:origin}:{})}});
 it('allows missing origin only when explicitly enabled by development adapter',()=>{expect(validateLiveUpgrade(request(),{allowMissingOrigin:true})).toBeNull();expect(validateLiveUpgrade(request())?.status).toBe(403);});
 it('rejects an unrelated origin even in development',()=>expect(validateLiveUpgrade(request('https://unrelated.example'),{allowMissingOrigin:true})?.status).toBe(403));
 it('accepts canonical same-origin hosted connection',()=>expect(validateLiveUpgrade(request('https://newlook.dealeriq.co'))).toBeNull());
});