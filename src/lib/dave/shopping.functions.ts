import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate } from '@/lib/release-gates';
import { daveSalesPrompt } from './sales-brain';
import { needsFromMessages, needsContext } from './needs';
import { guardReply } from './vehicle-chat-guard';
import { redactCreditScore,serviceDiscovery,shoppingFiltersFromMessages } from './shopping';
import { colorPivotReply } from './aging';
import { retailPriceReply } from './vehicle-guidance';
const entry = z.discriminatedUnion('kind', [z.object({kind:z.literal('vehicle'),access:z.string().regex(/^[a-f0-9]{64}$/)}),z.object({kind:z.literal('sign'),access:z.string().regex(/^[a-f0-9]{64}$/),guest:z.string().regex(/^[a-f0-9]{32}$/).optional()}),z.object({kind:z.literal('card'),access:z.string().regex(/^[a-z0-9]{8,32}$/)})]);
export const shoppingFilterSchema = z.object({ text:z.string().max(200),minSeats:z.number().int().min(1).max(50).nullable(),body:z.string().max(40),maxPrice:z.number().finite().nonnegative().max(10000000).nullable(),maxMileage:z.number().finite().nonnegative().max(2000000).nullable(),sort:z.enum(['recommended','price_asc','price_desc','aged']).optional(),color:z.string().max(40).optional(),colorFlexible:z.boolean().optional(),requiredFeatures:z.array(z.string().max(80)).max(24).optional(),towRequired:z.boolean().optional() });
export const shoppingSearch = createServerFn({method:'POST'}).inputValidator(d=>z.object({entry,filters:shoppingFilterSchema,selected:z.string().regex(/^[a-f0-9]{16}$/).nullable().optional()}).parse(d)).handler(async({data})=>{
  if(data.entry.kind==='sign') await (await import('@/lib/consumer/qr-entry.server')).requireSignAccess(data.entry.access,data.entry.guest);
  else if(data.entry.kind==='vehicle') await (await import('@/lib/traffic/guest.server')).requireVehicleShopper(data.entry.access);
  requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED,'Customer chat');
  const {shoppingInventory}=await import('./shopping.server');
  const {ctx,...r}=await shoppingInventory(data.entry,data.filters,data.selected);
  return {...r,dealer:ctx.dealer,salesperson:ctx.salesperson};
});

/** Card conversations stay ephemeral until the shopper explicitly submits through the existing attributed card form. */
export const cardShoppingTurn = createServerFn({method:'POST'}).inputValidator(d=>z.object({token:z.string().regex(/^[a-z0-9]{8,32}$/),selected:z.string().regex(/^[a-f0-9]{16}$/).nullable(),message:z.string().trim().min(1).max(1000),history:z.array(z.object({role:z.enum(['dave','customer']),body:z.string().max(1500)})).max(16),filters:shoppingFilterSchema,language:z.enum(['en','es']).default('en')}).parse(d)).handler(async({data})=>{
  requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED,'Customer chat');
  const {shoppingInventory}=await import('./shopping.server');
  const r=await shoppingInventory({kind:'card',access:data.token},shoppingFiltersFromMessages([...data.history,{role:'customer',body:data.message}],data.filters),data.selected);
  const {generateResponse}=await import('@lovable.dev/ai-gateway');
  const {acquisitionTurn}=await import('./acquisition.server');
  const acquisitionReply=await acquisitionTurn({kind:'card',access:data.token},[...data.history,{role:'customer',body:data.message}]);
  const priceReply=retailPriceReply([...data.history,{role:'customer',body:data.message}],r.active,data.language);
  const service=priceReply??acquisitionReply??serviceDiscovery(data.message) ?? colorPivotReply(r.preferences.hasColorAlternatives,false);
  const intel=data.selected?(await import('./vehicle-intel.server')).vehicleIntel:null;
  if(!service&&data.history.filter(m=>m.role==='customer').length>=15)throw new Error('This chat reached its limit. Tap Talk to the team to continue.');
  if(!service)await (await import('./shopping.server')).admitPublicAi({kind:'card',access:data.token},'text');
  const answer=service?null:await generateResponse({model:'openai/gpt-6-astra',reasoning:{effort:'low'},instructions:daveSalesPrompt(r.ctx.dealer,data.language)+'\n'+(data.language==='es'?'Language: reply only in natural Latin American Spanish. Keep dealership and vehicle names exactly as supplied.':''),input:JSON.stringify({ENTRY:{kind:'salesperson card',salesperson:r.ctx.salesperson},VEHICLE:r.active,INTEL:intel?await intel(data.selected??''):null,NEEDS:needsContext(needsFromMessages([...data.history,{role:'customer',body:data.message}]),r.active,r.vehicles,true),SHOPPING:r.vehicles,PREFERENCES:r.preferences,recent:data.history.map(m=>({...m,body:redactCreditScore(m.body)})),shopper:redactCreditScore(data.message)})});
  const text=service??answer?.output.flatMap(i=>i.type==='message'?i.content.flatMap(c=>c.type==='output_text'?[c.text]:[]):[]).join('')??'';
  return {reply:priceReply??acquisitionReply??guardReply(text,{price:r.active?.price??null,msrp:null,mileage:r.active?.mileage??null},data.language),message:redactCreditScore(data.message)};
});