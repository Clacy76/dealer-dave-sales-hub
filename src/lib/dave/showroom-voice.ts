/** Pure helpers for the public showroom chat's vehicle pinning and on-device voice. */
const TOKEN=/^[A-Za-z0-9_-]{8,128}$/;
export function validVehicleToken(value:unknown):string|null{return typeof value==='string'&&TOKEN.test(value)?value:null;}
/** Every follow-up keeps the exact pinned vehicle so replies stay about that car. */
export function vehicleTaggedMessage(token:string|null,text:string):string{return token?`[Vehicle selection: ${token}] ${text}`:text;}
/** Standalone chat link that reopens with the same vehicle pinned (no customer data in the URL). */
export function standaloneChatUrl(base:string,token:string|null,voice=false):string{
 const u=new URL(base);const t=validVehicleToken(token);if(t)u.searchParams.set('v',t);if(voice)u.searchParams.set('voice','1');return u.toString();
}
type PolicyDoc={permissionsPolicy?:{allowsFeature(f:string):boolean};featurePolicy?:{allowsFeature(f:string):boolean}};
/** False when an embedding page has not delegated the microphone (e.g. an iframe without allow="microphone"). */
export function microphoneAllowed(doc:PolicyDoc,framed:boolean):boolean{
 const p=doc.permissionsPolicy??doc.featurePolicy;
 if(p)try{return p.allowsFeature('microphone');}catch{/* fall through */}
 return !framed;
}
/** Exact attribute the website must add to its DealerIQ iframe for in-page voice. */
export const IFRAME_ALLOW_ATTRIBUTE='microphone; autoplay';
