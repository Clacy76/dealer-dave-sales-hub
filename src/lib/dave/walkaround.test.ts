import { describe, expect, it } from 'vitest';
import { walkaroundReply, readWalkaround, walkaroundCoverage, walkaroundEquipment, type WalkaroundTurn } from './walkaround';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import type { ShoppingVehicle } from './shopping';
const vehicle:PublicVehicleView={title:'2019 Chevrolet Silverado 1500',trim:'RST',vin:'3GCUYEED9KG199745',stock:'199745',price:26998,msrp:null,mileage:84036,color:'Northsky Blue Metallic',interior:null,condition:'used',available:true,specs:['5.3L V8','8-speed','4WD'],options:['Bedliner','Bluetooth','Backup camera','Optional blind spot monitor'],photos:[]};
const sheet={source:'fixture',verified:{'engine code':'L84',seats:'5',drivetrain:'4WD','blind spot monitor':'Optional'},unknown:[]};
const customer=(body:string)=>({role:'customer',body});
function answer(history:WalkaroundTurn[],message:string,v=vehicle,options:ShoppingVehicle[]=[],lookup=true,lang:'en'|'es'='en') {
  history.push(customer(message));const reply=walkaroundReply(history,v,sheet,options,lookup,lang);if(reply)history.push({role:'dave',body:reply});return reply;
}
describe('complete Academy-grounded QR walkaround',()=>{
  it('covers all seven requested stops after discovering use, without pretending to book or inspect',()=>{
    const h:WalkaroundTurn[]=[];answer(h,'Walk me around this vehicle');answer(h,'I use it for work and tools');answer(h,'My tools do not fit');answer(h,'Yes');answer(h,'Under $30,000');expect(readWalkaround(h)?.step).toBe(1);
    for(let i=2;i<=7;i++)expect(answer(h,'Next')).toContain(`Walkaround ${i}/7`);
    expect(walkaroundCoverage(h)).toEqual([1,2,3,4,5,6,7]);expect(readWalkaround(h)?.step).toBe(7);
    expect(h.map(x=>x.body).join(' ')).toContain('nothing has been sent or booked');expect(h.map(x=>x.body).join(' ')).toContain('not prove damage-free');
  });
  it('ties an actual listed feature to the stated job, not trim-typical equipment',()=>{
    const h=[customer('I use it for work and tools')];const reply=answer(h,'Walkaround stop 1');expect(reply).toContain('Bedliner');expect(reply).toContain('For your tools');expect(reply).not.toContain('Optional blind spot');
    const safety=answer(h,'Walkaround stop 4');expect(safety).toContain('Backup camera');expect(safety).not.toContain('blind spot monitor: Optional');expect(safety).not.toContain('six airbags');
    expect(walkaroundEquipment(vehicle,sheet).listed).not.toContain('Optional blind spot monitor');
  });
  it('retains exact public vehicle identity, unknown condition, and optional next steps',()=>{
    const h:WalkaroundTurn[]=[];const condition=answer(h,'Walkaround stop 6');expect(condition).toContain('199745');expect(condition).toContain('84,036 mi');expect(condition).toContain('no verified inspection or history');expect(condition).not.toContain('excellent condition');
    const last=answer(h,'Walkaround stop 7');expect(last).not.toContain('We’ve covered');expect(last).toContain('optional');
  });
  it('uses loaded trailer weight, separate payload/hitch/GCWR checks, and no VIN tow guarantee',()=>{
    const h=[customer('I am towing a camper at 7,000 pounds fully loaded and carry cargo 1,500 pounds')];const reply=answer(h,'Walkaround stop 5');expect(reply).toContain('camper at 7,000 lb');expect(reply).toContain('you stated 1,500 lb');expect(reply).toContain('GCWR');expect(reply).toContain('Tongue or pin');expect(reply).toContain('not confirmed on this VIN');expect(reply).not.toMatch(/can tow 7,000|rated for 7,000/);expect(reply).not.toContain('What is the trailer’s fully loaded weight?');
  });
  it('understands short answers to its exact loaded-weight and payload questions, never a quoted dollar price',()=>{
    const h=[customer('I tow a camper')];answer(h,'Walkaround stop 5');const next=answer(h,'7,000 pounds fully loaded');expect(next).toContain('camper at 7,000 lb');expect(next).not.toContain('What is the trailer’s fully loaded weight?');
    expect(answer(h,'1,500 pounds')).toContain('you stated 1,500 lb');
    const price=[customer('I tow a camper')];answer(price,'Walkaround stop 5');expect(answer(price,'$26,998')).toBeNull();
    const short=[customer('I tow a boat')];answer(short,'Walkaround stop 5');expect(answer(short,'7000')).toContain('boat at 7,000 lb');
    expect(answer(h,'Now I am towing a camper 8,000 pounds dry weight')).toContain('Does that weight include water');
  });
  it('pivots to only supplied filtered same-dealer candidates on a verified seat mismatch',()=>{
    const h=[customer('I need 7 seats for family')];const candidate:ShoppingVehicle={token:'a'.repeat(16),title:'2022 GMC Yukon',vin:null,stock:'REAL7',price:33000,mileage:50000,seats:7,body:'SUV',photo:null,lastSeen:null};
    const reply=answer(h,'Walk me around this vehicle',vehicle,[candidate,{...candidate,title:'Wrong fit sedan',seats:4},{...candidate,title:'Unknown seating',seats:null}]);expect(readWalkaround(h)?.paused).toBe(true);expect(reply).toContain('2022 GMC Yukon');expect(reply).not.toContain('Wrong fit sedan');expect(reply).not.toContain('Unknown seating');expect(reply).toContain('won’t keep pitching');
    expect(answer([customer('I need 7 seats')],'Walk me around this vehicle',vehicle,[candidate],false)).not.toContain('2022 GMC Yukon');
  });
  it('suspends for ordinary OTD/handoff questions, supports back/skip/stop and resets when car changes',()=>{
    const h:WalkaroundTurn[]=[];answer(h,'Walk me around this vehicle');answer(h,'Next');expect(answer(h,'What is the OTD?')).toBeNull();expect(readWalkaround(h)?.step).toBe(1);
    expect(answer(h,'Talk to the team')).toBeNull();expect(answer(h,'Skip')).toContain('Walkaround 2/7');expect(answer(h,'Back')).toContain('Walkaround 1/7');expect(answer(h,'End walkaround')).toContain('Walkaround ended');expect(readWalkaround(h)).toBeNull();
    answer(h,'Walk me around this vehicle');h.push(customer(`[Vehicle selection: ${'b'.repeat(16)}] Another car`));expect(readWalkaround(h)).toBeNull();expect(walkaroundCoverage(h)).toEqual([]);
  });
  it('has Spanish chapter navigation and no assumed photos, equipment or price',()=>{
    const h:WalkaroundTurn[]=[];expect(answer(h,'Iniciar recorrido guiado',vehicle,[],true,'es')).toContain('Recorrido 0/7');expect(answer(h,'Siguiente',vehicle,[],true,'es')).toContain('Recorrido 1/7');
    expect(answer([],'Walkaround stop 3',{...vehicle,price:null,options:[]})).toContain('not confirmed');expect(answer([],'Walk me around this vehicle',{...vehicle,available:false})).toBeNull();
  });
});