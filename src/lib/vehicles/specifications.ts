import { z } from 'zod';
import { oemSpecs, type OemIdentity } from './oem-specs';
export const factSchema = z.object({field:z.string().max(80),value:z.string().max(200),unit:z.string().max(60),source:z.string().max(160),url:z.string().url().max(600),scope:z.enum(['manufacturer_reported_vin','model_configuration']),configuration:z.string().max(200),match:z.enum(['reported','configuration_reference','needs_confirmation']),quote:z.string().max(800),reviewed:z.string().max(30)});
export const specificationsSchema = z.object({version:z.literal(1),vin:z.string().max(17),identity:z.object({year:z.string(),make:z.string(),model:z.string()}),vpic:z.array(factSchema).max(45),oem:z.array(factSchema).max(30),notices:z.array(z.string().max(400)).max(12)});
export type Specifications = z.infer<typeof specificationsSchema>;
export type SourcedFact = z.infer<typeof factSchema>;
const FIELDS: [string,string,string][] = [
 ['Series','Vehicle series',''],['DriveType','Drivetrain',''],['TransmissionStyle','Transmission',''],['TransmissionSpeeds','Transmission speeds','speeds'],
 ['EngineCylinders','Cylinders','cylinders'],['DisplacementL','Displacement','L'],['EngineHP','Horsepower','hp'],['EngineModel','Engine code',''],['EngineConfiguration','Engine layout',''],
 ['FuelTypePrimary','Fuel',''],['FuelTypeSecondary','Secondary fuel',''],['ElectrificationLevel','Electrification',''],['Seats','Seats','seats'],['SeatRows','Seat rows','rows'],['Doors','Doors','doors'],['BodyClass','Body',''],
 ['WheelBaseShort','Wheelbase','in'],['CurbWeightLB','Curb weight','lb'],['GVWR','GVWR class',''],['PlantCountry','Assembly country',''],
 ['AirBagLocFront','Front airbags',''],['AirBagLocSide','Side airbags',''],['AirBagLocCurtain','Curtain airbags',''],['ABS','ABS',''],['ESC','Stability control',''],['RearVisibilitySystem','Rear visibility system',''],
];
const EMPTY = /^(?:null|not applicable|not available|unknown|0)$/i;
export function specificationsFromVpic(row: Record<string, unknown>, vin: string): Specifications {
 const get = (key:string) => {const value=String(row[key] ?? '').trim();return !value || EMPTY.test(value) ? '' : value.slice(0,200);};
 const identity = {year:get('ModelYear'),make:get('Make'),model:get('Model')};
 const vpic = FIELDS.flatMap(([key,field,unit]): SourcedFact[] => {
   const raw=get(key);if(!raw)return [];
   if(unit && !/^\d+(?:\.\d+)?$/.test(raw))return [];
   const value=unit ? String(Number(raw)) : raw;
   return [{field,value,unit,scope:'manufacturer_reported_vin',configuration:'Manufacturer-reported VIN decode; not a build sheet',match:'reported',source:'NHTSA vPIC — manufacturer-reported data',url:`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`,quote:`${key}: ${raw}`,reviewed:''}];
 });
 const clean = !get('ErrorCode') || get('ErrorCode').split(',').every(c=>c.trim()==='0');
 const oem = clean ? oemSpecs({...identity,series:get('Series'),trim:get('Trim'),engineCode:get('EngineModel'),displacement:get('DisplacementL'),cylinders:get('EngineCylinders'),drivetrain:get('DriveType')}) : [];
 return {version:1,vin,identity,vpic,oem,notices:[
  'VIN decode is manufacturer-reported data, not an exact OEM build sheet. Optional means available, not installed.',
  ...(clean ? [] : ['Incomplete VIN decode: confirm identity and configuration before using OEM references.']),
  ...(oem.length ? ['OEM figures describe the labeled model-year/engine configuration, not this VIN’s installed options.'] : ['No reviewed OEM configuration source is available for this decode.']),
  'Exact towing, payload and optional packages remain unverified; confirm the VIN build/window sticker and vehicle labels.'
 ]};
}
/** Public catalog only; calling code must have already resolved/authorized vehicle identity. */
export function oemContext(identity: OemIdentity) {return oemSpecs(identity);}
export function specificationsMatch(report: Specifications | null | undefined, v:{vin:string;year:string;make:string;model:string}) {
 return report?.version===1 && report.vin===v.vin.toUpperCase() && report.identity.year===v.year && report.identity.make.toLowerCase()===v.make.toLowerCase() && report.identity.model.toLowerCase()===v.model.toLowerCase();
}
/** Deterministic sourced spec answers serve text and device speech alike; never compute exact towing from model maxima. */
export function specificationAnswer(report: Specifications | null | undefined, question:string, language: 'en' | 'es' = 'en'):string|null {
 const query: [RegExp,string[]][] = [[/horsepower|\bhp\b|caballos/i,['Horsepower']],[/torque/i,['Torque']],[/transmission|gearbox|transmisi/i,['Transmission','Transmission speeds']],[/drivetrain|front.wheel|four.wheel|\b4wd\b|\bawd\b/i,['Drivetrain']],[/cylinders|displacement|engine|motor/i,['Cylinders','Displacement','Engine code','Engine layout']],[/seats|seating|passengers|asientos/i,['Seats','Seat rows']],[/cargo|trunk|boot|maletero/i,['Trunk volume']],[/specifications|\bspecs\b/i,[]]];
 const matched=query.filter(([pattern])=>pattern.test(question));if(!matched.length)return null;
 const fields=matched.some(([,fields])=>!fields.length)?[]:matched.flatMap(([,fields])=>fields);
 if(!report)return language==='es' ? 'La consulta de especificaciones del VIN no está disponible. No puedo verificar esa especificación ahora; consulta la hoja de fabricación o etiqueta de ventana del fabricante, o vuelve a intentar.' : 'The VIN specification lookup is unavailable. I cannot verify that specification right now; check the OEM VIN build/window sticker or retry the decode.';
 const relevant=(f:SourcedFact)=>!fields.length || fields.includes(f.field);
 const facts=[...report.vpic.filter(relevant),...report.oem.filter(relevant)];
 if(!facts.length)return language==='es' ? 'Esa especificación no se reportó para este VIN y no hay una referencia revisada del fabricante que la confirme. Sigue sin verificarse; consulta la hoja de fabricación o etiqueta de ventana del fabricante.' : 'That specification was not reported for this VIN, and no matching reviewed OEM configuration reference supplies it. It remains unknown; check the OEM VIN build/window sticker.';
 if(language==='es')return facts.map(f=>`${f.field}: ${f.value}${f.unit ? ` ${f.unit}` : ''} — ${f.scope==='manufacturer_reported_vin' ? 'datos del VIN reportados por el fabricante en vPIC' : `${f.configuration}; ${f.match==='needs_confirmation' ? 'configuración por confirmar' : 'referencia de configuración, no prueba de fabricación de este VIN'}`}. Fuente: ${f.source} (${f.url}).`).join('\n')+'\nEstas cifras no verifican los paquetes opcionales instalados ni la capacidad exacta de remolque o carga útil.';
 return facts.map(f=>`${f.field}: ${f.value}${f.unit ? ` ${f.unit}` : ''} — ${f.scope==='manufacturer_reported_vin' ? 'manufacturer-reported vPIC VIN data' : `${f.configuration}; ${f.match==='needs_confirmation' ? 'configuration needs confirmation' : 'configuration reference, not VIN build proof'}`}. Source: ${f.source} (${f.url}).`).join('\n')+'\nInstalled optional packages and exact towing/payload are not verified by these figures.';
}
