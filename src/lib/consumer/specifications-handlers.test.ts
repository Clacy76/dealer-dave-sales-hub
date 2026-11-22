import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const ai=vi.hoisted(()=>vi.fn());
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{let validate:(v:unknown)=>unknown=v=>v;const b={middleware:()=>b,inputValidator:(v:typeof validate)=>{validate=v;return b;},handler:(h:(args:{data:unknown})=>unknown)=>(args:{data:unknown})=>h({data:validate(args.data)})};return b;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateResponse:ai}));
import { inspectionDave } from './inspection.functions';
import { shoppingDave, decodeVin } from './shopping.functions';
import { decodeVehicleVin } from './vin.functions';
import { emptyCar } from './shopping';
const vin='3GCUYEED9KG199745';
const row={ModelYear:'2019',Make:'CHEVROLET',Model:'Silverado',Series:'1500',Trim:'RST',EngineModel:'L84',EngineCylinders:'8',DisplacementL:'5.3',DriveType:'4WD',TransmissionStyle:'Automatic',TransmissionSpeeds:'8',Seats:'6',ErrorCode:'0'};
const vehicle={vin,year:'2019',make:'Chevrolet',model:'Silverado',trim:'RST',mileage:''};
const assessment={summary:'Fixture visual report only',areas:[],findings:[],mechanicChecks:[],limitations:[]};
beforeEach(()=>{ai.mockReset();vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({Results:[row]}))));});afterEach(()=>vi.unstubAllGlobals());
it('actual Inspect decode exposes OEM and vPIC immediately without AI or storage',async()=>{const r=await decodeVehicleVin({data:{vin}});expect(r.vehicle?.specifications?.oem[0]?.value).toBe('355');expect(r.vehicle?.specifications?.vpic.find(f=>f.field==='Seats')?.value).toBe('6');expect(ai).not.toHaveBeenCalled();});
it('actual Scan row-style decode exposes all sourced fields',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({Results:[{Variable:'Model Year',Value:'2019'},{Variable:'Make',Value:'CHEVROLET'},{Variable:'Model',Value:'Silverado'},{Variable:'Series',Value:'1500'},{Variable:'Engine Model',Value:'L84'},{Variable:'Displacement (L)',Value:'5.3'},{Variable:'Engine Number of Cylinders',Value:'8'},{Variable:'Number of Seats',Value:'6'}]}))));
 const r=await decodeVin({data:{vin}});expect(r.car?.specifications?.oem[0]?.value).toBe('355');expect(r.car?.specifications?.vpic.find(f=>f.field==='Seats')?.value).toBe('6');
});
it('actual Inspect follow-up accepts completed D.A.I.V.E. history and re-reads sourced facts for text/device speech',async()=>{
 const r=await inspectionDave({data:{vehicle,assessment,question:'What horsepower and torque?',history:[{role:'You',text:'Tell me about it'},{role:'D.A.I.V.E.',text:'What would you like to know?'}]}});expect(r.reply).toContain('355 hp');expect(r.reply).toContain('GM Customer Care');expect(r.reply).not.toContain('420');expect(ai).not.toHaveBeenCalled();
});
it('shopping handler does not trust shopper-supplied fake specification badges',async()=>{
 const car={...emptyCar(),...vehicle,id:'fixture',confirmed:true,source:'vin' as const};
 const r=await shoppingDave({data:{cars:[car],question:'How many seats?',preferences:''}});expect(r.reply).toContain('6 seats');expect(ai).not.toHaveBeenCalled();
});
it('unavailable provider returns honest unknown before AI or invented OEM figures',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('{}',{status:503})));const r=await inspectionDave({data:{vehicle,assessment,question:'What horsepower?',history:[]}});expect(r.reply).toContain('unavailable');expect(r.reply).not.toContain('355');expect(ai).not.toHaveBeenCalled();
});
it('a substituted year/model cannot attach this VIN’s specifications to a different review',async()=>{
 const r=await inspectionDave({data:{vehicle:{...vehicle,year:'2026',make:'Volkswagen',model:'Jetta'},assessment,question:'What horsepower?',history:[]}});expect(r.reply).toContain('unavailable');expect(r.reply).not.toContain('355');expect(ai).not.toHaveBeenCalled();
});
it('non-spec question receives separately sourced specs without stripping reviewed body/engine',async()=>{
 ai.mockResolvedValue({output:[{type:'message',content:[{type:'output_text',text:'A visual-only report.'}]}]});await inspectionDave({data:{vehicle:{...vehicle,body:'Pickup',engine:'5.3L'},assessment,question:'What should a mechanic check?',history:[]}});const input=JSON.parse(ai.mock.calls[0]?.[0].input??'{}');expect(input.vehicle.body).toBe('Pickup');expect(input.specifications.oem[0].value).toBe('355');
});
