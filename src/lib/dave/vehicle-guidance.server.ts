import { vinSpecifications } from '@/lib/vehicles/vpic.server';
import { specificationAnswer } from '@/lib/vehicles/specifications';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import { guidanceKind, vehicleGuidance } from './vehicle-guidance';
import type { SpecSheet } from './vehicle-specs';
/** Caller must first validate the chat secret and same-dealer selected vehicle through shoppingInventory. Read only. */
export async function publicVehicleGuidance(messages: {role:string;body:string}[], vehicle: PublicVehicleView, language: 'en' | 'es') {
  const question=[...messages].reverse().find(m=>m.role==='customer')?.body??'';
  // Educational national APR context (text and live voice share this path); deterministic, never a quote.
  const mr = await import('./market-rates');
  const lastDave=[...messages].reverse().find(m=>m.role==='dave'||m.role==='assistant')?.body??'';const score=mr.parseSelfReportedScore(question);
  if (mr.wantsRateContext(question) || (/approximate (score|whole number)|puntaje aproximado|número aproximado/i.test(lastDave) && score.kind!=='none')) {
    const cond = mr.conditionFrom(question) ?? (vehicle.condition==='new'?'new':vehicle.condition?'used':null);
    return mr.marketRateReply({score,condition:cond,language});
  }
  // Deterministic public specs follow the caller's existing same-dealer/selected-VIN authorization.
  if(specificationAnswer(null,question)!==null && guidanceKind(messages)!=='towing' && guidanceKind(messages)!=='otd'){
    const report=vehicle.vin?await vinSpecifications(vehicle.vin):null;
    return specificationAnswer(report,question,language);
  }
  const kind = guidanceKind(messages); if (!kind) return null;
  let sheet: SpecSheet | null = null;
  if (kind === 'towing' && vehicle.vin) {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const cached = await supabaseAdmin.from('vehicle_spec_sheets').select('specs').eq('vin', vehicle.vin).limit(1).maybeSingle();
    const data = cached.data?.specs;
    if (data && typeof data === 'object' && !Array.isArray(data) && data['verified'] && typeof data['verified'] === 'object' && !Array.isArray(data['verified'])) {
      const verified: Record<string,string> = {};
      for (const [key,value] of Object.entries(data['verified'])) if (typeof value === 'string') verified[key] = value;
      sheet = {source:'Cached VIN decode',verified,unknown:[]};
    }
  }
  return vehicleGuidance(messages, vehicle, sheet, language);
}