import { describe, expect, it } from 'vitest';
import { readWalkaround, walkaroundReply, type WalkaroundTurn } from './walkaround';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';

const vehicle:PublicVehicleView={title:'2019 Chevrolet Silverado 1500',trim:'RST',vin:'3GCUYEED9KG199745',stock:'199745',price:26998,msrp:null,mileage:84036,color:null,interior:null,condition:'used',available:true,specs:[],options:[],photos:[]};
function turn(history:WalkaroundTurn[],body:string,lang:'en'|'es'='en') {
  history.push({role:'customer',body});
  const reply=walkaroundReply(history,vehicle,null,[],true,lang);
  if(reply===null)throw new Error('Expected a deterministic tour reply');
  history.push({role:'dave',body:reply});
  return readWalkaround(history)?.step;
}
describe('Academy broad → example → confirmation discovery',()=>{
  it('keeps discovery before equipment until the shopper provides an example and confirms the priority',()=>{
    const history:WalkaroundTurn[]=[];
    expect(turn(history,'Walk me around this vehicle')).toBe(0);
    expect(turn(history,'I use it for work and tools')).toBe(0);
    expect(turn(history,'The cargo does not fit in my current car')).toBe(0);
    expect(turn(history,'Yes')).toBe(0);
    expect(turn(history,'Under $30,000')).toBe(1);
  });
  it('does not treat a correction as confirmation',()=>{
    const history:WalkaroundTurn[]=[];
    for(const body of ['Walk me around this vehicle','Work','My tools do not fit'])turn(history,body);
    expect(turn(history,'Yes, but actually passenger space matters more')).toBe(0);
    expect(turn(history,'Yes')).toBe(0);
    expect(turn(history,'Prefer not to share a price range')).toBe(1);
  });
  it('makes discovery and budget skippable without requiring credit or contact',()=>{
    const skipped:WalkaroundTurn[]=[];
    turn(skipped,'Walk me around this vehicle');
    expect(turn(skipped,'Next')).toBe(1);
    const history:WalkaroundTurn[]=[];
    for(const body of ['Iniciar recorrido guiado','Uso diario','El estacionamiento es difícil','Sí'])expect(turn(history,body,'es')).toBe(0);
    expect(turn(history,'Omitir','es')).toBe(1);
  });
});