/** Shopper presence for D.A.I.V.E. handoffs. Entry channel and confirmed physical presence are tracked separately;
 * a QR scan alone never asserts the shopper is on the lot. Pure — display only, never authorization. */
export type Presence='on_lot'|'online'|'unconfirmed';
export type StatedPresence='on_lot'|'online'|'unstated';
export type Entry='website'|'qr';
export const PRESENCE_LABEL:Record<Presence,string>={on_lot:'On lot',online:'Online',unconfirmed:'Location unconfirmed'};

const ON_LOT=[/\bi(?:'|’)?m\s+(?:at|in)\s+(?:the\s+|your\s+)?(?:dealership|showroom|store|lot)\b/i,/\bi\s+am\s+(?:at|in)\s+(?:the\s+|your\s+)?(?:dealership|showroom|store|lot)\b/i,/\bi(?:'|’)?m\s+(?:here\s+)?on\s+(?:the|your)\s+lot\b/i,/\bestoy\s+en\s+(?:el\s+|la\s+)?(?:concesionario|agencia|tienda|lote|sal[oó]n)\b/i];
const NEGATED=/\b(?:not|n['’]t|no)\b[^.?!]{0,20}\b(?:at|in|on|en)\b/i;
/** Explicit first-person statement that the shopper is physically at the store. */
export function statesOnLot(text:string):boolean{const t=stripSelectionTag(text);return ON_LOT.some(r=>r.test(t))&&!NEGATED.test(t);}

export function presenceFor(i:{channel:string;entry?:unknown;stated?:unknown;customerTexts?:readonly string[]}):Presence{
  if(i.stated==='on_lot'||(i.customerTexts??[]).some(statesOnLot))return 'on_lot';
  if(i.channel==='in_person')return 'on_lot';// staff-logged in-person conversation
  if(i.stated==='online')return 'online';
  if(i.channel==='web_chat')return i.entry==='website'?'online':'unconfirmed';
  if(['phone','sms','email'].includes(i.channel))return 'online';
  return 'unconfirmed';
}
/** Ask "Are you at the dealership now?" only when the entry and chat don't already answer it. */
export function shouldAskPresence(entry:Entry,customerTexts:readonly string[]):boolean{return entry!=='website'&&!customerTexts.some(statesOnLot);}

export const ROUTING:Record<Presence,string>={
  on_lot:'In-person assistance: the shopper says they are at the store. Greet them in the showroom.',
  online:'Online follow-up: reply using the contact details the shopper chose to share. Texting and email are not connected here, so contact them directly and log it.',
  unconfirmed:'Location unconfirmed: ask whether they are at the store before sending someone to greet them.',
};

const TAG=/\[Vehicle selection:\s*([A-Za-z0-9_-]{8,128})\]\s*/g;
export function stripSelectionTag(body:string):string{return body.replace(TAG,'');}
/** Most recent vehicle the shopper pinned in the transcript. */
export function lastVehicleSelection(bodies:readonly string[]):string|null{let last:string|null=null;for(const b of bodies)for(const m of b.matchAll(TAG))last=m[1]!;return last;}

/** Conversation alerts open the exact thread inside the alert's own dealership. */
export type AlertTarget={kind:'thread';dealershipId:string;conversation:string}|{kind:'path';to:string};
export function alertTarget(a:{link_path:string|null;entity:string|null;entity_id:string|null}):AlertTarget|null{
  if(!a.link_path)return null;
  const m=/^\/d\/([0-9a-f-]{36})\/conversations$/i.exec(a.link_path);
  if(m&&a.entity==='conversation'&&a.entity_id&&/^[0-9a-f-]{36}$/i.test(a.entity_id))return {kind:'thread',dealershipId:m[1]!,conversation:a.entity_id};
  return {kind:'path',to:a.link_path};
}
