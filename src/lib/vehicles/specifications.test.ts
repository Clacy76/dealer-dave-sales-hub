import { describe, expect, it } from 'vitest';
import { oemSpecs, VW_2025_SOURCE, VW_2026_SOURCE, GM_ENGINE_SOURCE } from './oem-specs';
import { specificationsFromVpic, specificationAnswer, specificationsMatch } from './specifications';
const vin='3GCUYEED9KG199745';
const row={ModelYear:'2019',Make:'CHEVROLET',Model:'Silverado',Series:'1500',Trim:'RST',EngineModel:'L84 - DI, DFM, ALUM, GEN 5, VAR 2',EngineCylinders:'8',DisplacementL:'5.3',DriveType:'4WD/4-Wheel Drive/4x4',TransmissionStyle:'Automatic',TransmissionSpeeds:'8',Seats:'6',EngineHP:'',ErrorCode:'0'};
describe('manufacturer-reported VIN specifications',()=>{
 it('surfaces available drivetrain/transmission/cylinders/displacement/seats with units, not invented horsepower',()=>{
  const s=specificationsFromVpic(row,vin);expect(s.vpic.map(f=>[f.field,f.value,f.unit])).toEqual(expect.arrayContaining([['Cylinders','8','cylinders'],['Displacement','5.3','L'],['Seats','6','seats'],['Transmission speeds','8','speeds'],['Drivetrain','4WD/4-Wheel Drive/4x4','']]));expect(s.vpic.find(f=>f.field==='Horsepower')).toBeUndefined();
 });
 it('matches Silverado series and L84 official engine reference without treating it as an installed package or towing rating',()=>{
  const s=specificationsFromVpic(row,vin);expect(s.oem.map(f=>[f.field,f.value,f.unit])).toEqual([['Horsepower','355','hp'],['Torque','383','lb-ft']]);expect(s.oem.every(f=>f.scope==='model_configuration'&&f.url===GM_ENGINE_SOURCE)).toBe(true);expect(s.oem.find(f=>/tow|package/i.test(f.field))).toBeUndefined();
 });
 it('unknown Silverado engine retains separately labeled conditional alternatives, not exact horsepower',()=>{
  const s=specificationsFromVpic({...row,EngineModel:'',DisplacementL:'',EngineCylinders:''},vin);expect(s.oem.map(f=>f.value)).toEqual(['355','383','420','460']);expect(s.oem.every(f=>f.match==='needs_confirmation')).toBe(true);expect(specificationAnswer(s,'horsepower')).toContain('configuration needs confirmation');
 });
 it('never matches 2500/LD or conflicting engine',()=>{
  expect(oemSpecs({year:'2019',make:'Chevrolet',model:'Silverado',series:'2500'})).toEqual([]);expect(oemSpecs({year:'2019',make:'Chevrolet',model:'Silverado 1500 LD'})).toEqual([]);expect(specificationsFromVpic({...row,EngineModel:'L87',DisplacementL:'5.3'},vin).oem).toEqual([]);
 });
 it('invalid/incomplete decode does not choose OEM configuration',()=>{expect(specificationsFromVpic({...row,ErrorCode:'1,5'},vin).oem).toEqual([]);});
 it('missing/malformed/zero measurements stay absent, never NaN or guessed values',()=>{const s=specificationsFromVpic({...row,DisplacementL:'unreadable',Seats:'0',EngineHP:null},vin);expect(s.vpic.some(f=>['Displacement','Seats','Horsepower'].includes(f.field))).toBe(false);});
 it('VW model-year sources retain different fuel tank values and reject GLI/2.0L',()=>{
  const v={make:'Volkswagen',model:'Jetta',displacement:'1.5',cylinders:'4'};
  expect(oemSpecs({...v,year:'2025'}).find(f=>f.field==='Fuel tank')).toMatchObject({value:'13.2',url:VW_2025_SOURCE});expect(oemSpecs({...v,year:'2026'}).find(f=>f.field==='Fuel tank')).toMatchObject({value:'12.8',url:VW_2026_SOURCE});expect(oemSpecs({...v,year:'2026'}).find(f=>f.field==='Horsepower')?.value).toBe('158');expect(oemSpecs({...v,year:'2026',trim:'GLI'})).toEqual([]);expect(oemSpecs({...v,year:'2026',displacement:'2.0'})).toEqual([]);expect(oemSpecs({...v,year:'2024'})).toEqual([]);
 });
 it('stale or substituted identity cannot retain another vehicle report',()=>{
  const s=specificationsFromVpic(row,vin);const v={vin,year:'2019',make:'Chevrolet',model:'Silverado'};expect(specificationsMatch(s,v)).toBe(true);expect(specificationsMatch(s,{...v,vin:'1HGCM82633A004352'})).toBe(false);expect(specificationsMatch(s,{...v,year:'2020'})).toBe(false);
 });
 it('provider unavailable answer has no fabricated fact and does not hijack towing guidance',()=>{expect(specificationAnswer(null,'How many seats?')).toContain('unavailable');expect(specificationAnswer(null,'What does it tow?')).toBeNull();});
 it('Spanish source explanations preserve units, source and uncertainty',()=>{const s=specificationsFromVpic(row,vin);const answer=specificationAnswer(s,'caballos y torque','es');expect(answer).toContain('355 hp');expect(answer).toContain('383 lb-ft');expect(answer).toContain('Fuente:');expect(answer).toContain('no prueba de fabricación de este VIN');});
});
