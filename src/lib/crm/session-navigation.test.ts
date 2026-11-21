import {describe,expect,it} from 'vitest';
import {orderedShopperSessions,sessionSearch,shopperSessionLink} from './session-navigation';
import type {ShopperSession} from './shopper-sessions';
const id='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222',dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9';
const session:ShopperSession={id,kind:'vehicle',title:'Fixture vehicle',createdAt:'2026-11-21T19:00:00Z',lastActiveAt:null,turns:2,conversationId:null,test:true,expired:false,channel:'qr'};
describe('session navigation and active-first queue',()=>{
  it('deep links exact session kind/id without including contact or auth data',()=>{
    expect(shopperSessionLink(dealer,'website',id)).toBe(`/d/${dealer}/conversations?shopperSession=${id}&sessionKind=website`);
    expect(sessionSearch({shopperSession:id,sessionKind:'website'})).toEqual({shopperSession:id,sessionKind:'website'});
    expect(sessionSearch({shopperSession:id,sessionKind:'unknown'})).toEqual({});expect(sessionSearch({shopperSession:'https://attacker.test',sessionKind:'vehicle'})).toEqual({});
    expect(()=>shopperSessionLink('bad','vehicle',id)).toThrow();
  });
  it('promotes observed engaged sessions over newer page-open sessions without mutating history/selection',()=>{
    const rows=[{...session,id:second,createdAt:'2026-11-21T20:00:00Z'},session];
    const ordered=orderedShopperSessions(rows,{[`vehicle:${id}`]:'2026-11-21T20:00:30Z'},Date.parse('2026-11-21T20:01:00Z'));
    expect(ordered.map(s=>s.id)).toEqual([id,second]);expect(rows.map(s=>s.id)).toEqual([second,id]);expect(ordered[0]).toBe(session);
  });
  it('does not call expired or historical sessions active solely from creation time',()=>{
    const rows=[session,{...session,id:second,expired:true,lastActiveAt:'2026-11-21T20:00:30Z'}];
    expect(orderedShopperSessions(rows,{},Date.parse('2026-11-21T20:01:00Z'))).toHaveLength(2);
    expect(session.lastActiveAt).toBeNull();
  });
});