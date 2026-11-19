import {describe,expect,it} from 'vitest';
import {alertTarget,lastVehicleSelection,presenceFor,shouldAskPresence,statesOnLot,stripSelectionTag} from './handoff-presence';
describe('handoff presence',()=>{
  it('website conversation starts Online',()=>expect(presenceFor({channel:'web_chat',entry:'website'})).toBe('online'));
  it('explicit shopper statement overrides to On lot, keeping website entry',()=>expect(presenceFor({channel:'web_chat',entry:'website',customerTexts:["I'm at the dealership now"]})).toBe('on_lot'));
  it('a QR scan alone does not assert presence',()=>expect(presenceFor({channel:'web_chat',entry:'qr'})).toBe('unconfirmed'));
  it('missing source is Location unconfirmed',()=>expect(presenceFor({channel:'web_chat'})).toBe('unconfirmed'));
  it('shopper answering "online" is Online',()=>expect(presenceFor({channel:'web_chat',entry:'qr',stated:'online'})).toBe('online'));
  it('negated or vague statements do not count',()=>{expect(statesOnLot("I'm not at the dealership")).toBe(false);expect(statesOnLot('Is the dealership open?')).toBe(false);expect(statesOnLot('Estoy en el concesionario')).toBe(true);});
  it('asks only when needed',()=>{expect(shouldAskPresence('website',[])).toBe(false);expect(shouldAskPresence('qr',[])).toBe(true);expect(shouldAskPresence('qr',["I'm in the showroom"])).toBe(false);});
  it('finds the last pinned vehicle and hides the tag',()=>{expect(lastVehicleSelection(['[Vehicle selection: aaaaaaaa1] hi','[Vehicle selection: bbbbbbbb2] price?'])).toBe('bbbbbbbb2');expect(stripSelectionTag('[Vehicle selection: bbbbbbbb2] price?')).toBe('price?');});
  it('handoff alert deep-links to the exact thread in its own dealership',()=>{const d='11111111-1111-1111-1111-111111111111',c='22222222-2222-2222-2222-222222222222';expect(alertTarget({link_path:`/d/${d}/conversations`,entity:'conversation',entity_id:c})).toEqual({kind:'thread',dealershipId:d,conversation:c});expect(alertTarget({link_path:'/x',entity:null,entity_id:null})).toEqual({kind:'path',to:'/x'});});
});
