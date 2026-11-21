import {describe,expect,it} from 'vitest';
import {summarize,sessionChannel,bySource,type ChatRow} from './website-chat';
const row=(p:Partial<ChatRow>):ChatRow=>({dealership_id:'d1',dealership_name:'Fixture Motors',sign_id:'s1',sign_name:'Showroom',campaign:'showroom',created_at:'2026-11-20T00:00:00Z',turns:0,conversation_id:null,transcript:[],...p});
describe('website chat analytics',()=>{
  it('labels untagged historical sessions unknown',()=>{expect(sessionChannel([{role:'customer',body:'hi'}])).toBe('unknown');});
  it('reads forward website and qr tags',()=>{expect(sessionChannel([{role:'customer',body:'hi',entry:'website'}])).toBe('website');expect(sessionChannel([{role:'customer',body:'x',entry:'qr'}])).toBe('qr');});
  it('counts sessions, turns, handoffs and non-lead chats',()=>{
    const s=summarize([row({turns:3,conversation_id:'c1'}),row({turns:2}),row({turns:null})]);
    expect(s).toMatchObject({sessions:3,turns:5,handoffs:1,nonLead:2});
  });
  it('counts voice and text only from recorded customer input',()=>{
    const s=summarize([row({transcript:[{role:'customer',input:'voice',entry:'website'},{role:'dave'},{role:'customer',input:'text'},{role:'customer'}]})]);
    expect(s.customerTurns).toEqual({voice:1,text:1,select:0,unknown:1});expect(s.channel.website).toBe(1);
  });
  it('keeps dealerships separate when grouping',()=>{expect(bySource([row({}),row({dealership_id:'d2',dealership_name:'Other'})]).length).toBe(2);});
});
