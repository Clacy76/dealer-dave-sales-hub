import {describe,expect,it} from 'vitest';
import {microphoneAllowed,standaloneChatUrl,vehicleTaggedMessage} from './showroom-voice';
describe('showroom vehicle pinning and voice',()=>{
 it('tags follow-ups with the exact selected vehicle',()=>{expect(vehicleTaggedMessage('abc12345','Mileage?')).toBe('[Vehicle selection: abc12345] Mileage?');expect(vehicleTaggedMessage(null,'Hi')).toBe('Hi');});
 it('standalone link preserves the vehicle and voice request only',()=>{expect(standaloneChatUrl('https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2','abc12345',true)).toBe('https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2?v=abc12345&voice=1');expect(standaloneChatUrl('https://x.test/talk/a','bad token!')).toBe('https://x.test/talk/a');});
 it('detects an iframe that did not delegate the microphone',()=>{expect(microphoneAllowed({permissionsPolicy:{allowsFeature:()=>false}},true)).toBe(false);expect(microphoneAllowed({permissionsPolicy:{allowsFeature:()=>true}},true)).toBe(true);expect(microphoneAllowed({},true)).toBe(false);expect(microphoneAllowed({},false)).toBe(true);});
});
