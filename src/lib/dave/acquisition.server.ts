import type { Json } from '@/integrations/supabase/types';
import { authorizeShopping } from './shopping.server';
import { deployedTools, type VisitTools } from './visit.server';
import { planAcquisition, wantedRules, type ServiceMessage, type WantedVehicle, type AcquisitionRequest } from './acquisition';
import { CUSTOMER_QR_SUBMISSION_ENABLED } from '../release-gates';
import type { ShoppingEntry } from './shopping';

export async function loadWanted(entry: ShoppingEntry): Promise<WantedVehicle[]> {
  const ctx = await authorizeShopping(entry);
  const { supabaseAdmin: a } = await import('@/integrations/supabase/client.server');
  const r = await a.from('dave_agent_versions').select('config').eq('dealership_id',ctx.dealerId).eq('state','published').maybeSingle();
  if(r.error)throw Error('Wanted list unavailable');
  return wantedRules(r.data?.config);
}
export function acquisitionPayload(r: AcquisitionRequest): Record<string,Json> {
  const v=r.vehicle;
  return {name:r.name,email:r.email,phone:r.phone,consent:true,followup:false,appointment:'appraisal',time:`Acquisition ${r.intent==='sale'?'SALE ONLY; no purchase required':'sale/trade'}; waiting: ${r.location}`.slice(0,200),trade:JSON.stringify({year:v.year,make:v.make,model:v.model,miles:v.mileage,trim:v.trim,wanted:r.matches}).slice(0,300)};
}
/** Real deployed atomic routing, never an invented acquisition RPC. Finance stays in consented transcript. */
export async function acquisitionTurn(entry: ShoppingEntry,messages: ServiceMessage[],rules?:WantedVehicle[],tools?:VisitTools,enabled=CUSTOMER_QR_SUBMISSION_ENABLED):Promise<string|null>{
  if(!messages.some(m=>(m.role==='customer'||m.role==='user')&&/oil change|\bservice\b/i.test(m.body)))return null;
  let criteria:WantedVehicle[];
  try{criteria=rules??await loadWanted(entry);}catch{return 'I couldn’t check the dealership’s wanted list right now. Please ask the service desk; there’s no obligation to trade or sell.';}
  const plan=planAcquisition(messages,criteria);
  if(!plan)return null;
  if(!plan.request)return plan.reply;
  const lastDave=[...messages].reverse().find(m=>m.role==='dave'||m.role==='assistant');
  if(lastDave&&/couldn’t send|couldn't send/i.test(lastDave.body)&&! /retry|try again|@|phone/i.test(messages[messages.length-1]?.body??''))return null;
  if(!enabled)return 'Appraisal requests are unavailable right now. Nothing was sent; you can ask the service desk directly.';
  if(entry.kind==='card')return 'Please use your salesperson’s contact form for an appraisal review. I haven’t sent a request; selling without buying is an option.';
  const r=plan.request;
  try {
    if(entry.kind==='sign') {
      const ctx=await authorizeShopping(entry);
      const {supabaseAdmin:a}=await import('@/integrations/supabase/client.server');
      const settings=await a.from('dave_qr_settings').select('service_trade_enabled').eq('dealership_id',ctx.dealerId).maybeSingle();
      const chatScope=ctx.signChatId?await a.from('dave_qr_chats').select('sign_id').eq('id',ctx.signChatId).eq('dealership_id',ctx.dealerId).maybeSingle():null;
      const sign=chatScope?.data?await a.from('signage_signs').select('journey').eq('id',chatScope.data.sign_id).eq('dealership_id',ctx.dealerId).maybeSingle():null;
      if(!settings.data?.service_trade_enabled||sign?.data?.journey!=='service')return 'Service appraisal requests are not enabled here. Nothing was sent; please ask the service desk.';
      const t=tools??deployedTools('sign');
      const chat=await t.get(entry.access);
      if(chat.submitted)return 'Your earlier request is already with the team; I haven’t sent another.';
      const payload={...acquisitionPayload(r),tradeConsent:true,trade:{year:r.vehicle.year,make:r.vehicle.make,model:r.vehicle.model,mileage:r.vehicle.mileage},vehicleId:null,interest:`Acquisition ${r.intent}; ${r.vehicle.trim}; wanted: ${criteria.filter(x=>r.matches.includes(x.id)).map(x=>`${x.make} ${x.model}: ${x.reason}`).join('; ')}`.slice(0,300),appointmentKind:'appraisal',requestedTime:`Pending appraisal; waiting ${r.location}`.slice(0,200)};
      if(!await t.submit(entry.access,payload))throw Error('Not confirmed');
    } else {
      const t=tools??deployedTools();const chat=await t.get(entry.access);
      if(chat.submitted)return 'Your earlier request is already with the team; I haven’t sent another.';
      if(!r.email||!r.phone)return 'I couldn’t send the appraisal request: this vehicle chat’s current service requires both email and phone. You can ask the service desk directly without giving me a phone number. Nothing was sent.';
      if(!await t.submit(entry.access,acquisitionPayload(r)))throw Error('Not confirmed');
    }
    return 'Your acquisition/appraisal request has been sent to the dealership team. It’s pending their review—not an offer, CPO approval or confirmed equity. Selling without buying is an option.';
  } catch{return 'I couldn’t send the appraisal request, so nothing is confirmed. Please ask the service desk directly; there’s no obligation to buy.';}
}