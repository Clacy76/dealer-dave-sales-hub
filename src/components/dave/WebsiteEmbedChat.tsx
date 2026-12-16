import {useEffect,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {ArrowLeft} from 'lucide-react';
import {DealerQrChat} from '@/components/dave/DealerQrChat';
import {QrShopperEntry} from '@/components/consumer/QrShopperEntry';
import {GarageProvider} from '@/components/garage/Garage';
import {WebsiteBrowse,type BrowseVehicle} from '@/components/dave/WebsiteBrowse';
import {Button} from '@/components/ui/button';
import {useAuth} from '@/lib/auth';
import {assistantDisplayName} from '@/lib/assistant-brand';
import {websiteEmbedVehicle} from '@/lib/dave/website-embed.functions';
import {embedChatUrl,trustedWebsiteMessage,type WebsiteEmbed} from '@/lib/dave/website-embed';
import {BROWSE_COPY,ChatLanguagesProvider,useWebsiteChatLanguage} from '@/lib/dave/website-chat-i18n';
import type {QrContext} from '@/lib/dave/qr.functions';
type Vehicle={id?:string;token:string;vin:string|null;title:string;photo?:string|null};
/** One reviewed website embed: accepts context only from its own origin(s)/dealer and matches VINs only in that store. */
export function WebsiteEmbedChat({embed,context}:{embed:WebsiteEmbed;context:QrContext|null}){
 const match=useServerFn(websiteEmbedVehicle);const name=embed.dealerName;
 const [origin,setOrigin]=useState<string|null>(null),[vehicle,setVehicle]=useState<Vehicle|null>(null),[notice,setNotice]=useState(''),[siteVin,setSiteVin]=useState<string|null>(null),[settled,setSettled]=useState(false);
 useEffect(()=>{
  let active=true,latest=0;
  const receive=async(event:MessageEvent)=>{
   if(event.source!==window.parent)return;
   const incoming=trustedWebsiteMessage(event.origin,event.data,embed.slug);if(!incoming)return;
   const n=++latest;setOrigin(event.origin);setVehicle(null);setNotice('');setSiteVin(incoming.vin);
   // Entry waits for the latest VIN match so a verified shopper never starts in Showroom ahead of a slow lookup.
   if(!incoming.vin){setSettled(true);return;}
   setSettled(false);
   try{const v=await match({data:{slug:embed.slug,vin:incoming.vin}});if(active&&n===latest){setVehicle(v);setNotice(v?'':`This website vehicle could not be matched to current public ${name} inventory. D.A.V.E. can still help with the store’s available cars.`);}}catch{if(active&&n===latest)setNotice(`Vehicle context is unavailable. You can still talk with ${name}’s D.A.V.E.`);}
   finally{if(active&&n===latest)setSettled(true);}
  };
  window.addEventListener('message',receive);
  // Ask each approved origin; the browser delivers only to the actual parent's origin.
  for(const o of embed.origins)window.parent.postMessage({type:'dealeriq:ready'},o);
  return()=>{active=false;window.removeEventListener('message',receive);};
 },[match,embed]);
 const url=embedChatUrl(embed,typeof window==='undefined'?undefined:window.location.origin);
 if(!origin||!context)return <main className="mx-auto max-w-lg p-6"><h1 className="text-xl font-bold">{name} · D.A.V.E.</h1><p className="my-4 text-muted-foreground">{context?`Chat is available from ${name}’s official website or in a separate window.`:`Website chat is temporarily unavailable. Please contact ${name} directly.`}</p><Button asChild variant="outline"><a href={url} target="_blank" rel="noopener noreferrer">Open {name} chat</a></Button></main>;
 if(!settled)return <main className="mx-auto max-w-lg p-6"><p role="status" className="text-sm text-muted-foreground">{name} · D.A.V.E.…</p></main>;
 return <WebsiteStoreChat embed={embed} context={context} siteVehicle={vehicle} siteVin={vehicle?null:siteVin} notice={notice}/>;
}

/**
 * Browse first, then chat. Inventory is open before sign-in; the chat keeps the store's own verification step and the
 * chosen car travels through it in this same window. My Garage saves use their own email code and stay private to the shopper.
 */
export function WebsiteStoreChat({embed,context,siteVehicle=null,siteVin=null,notice='',returnSite}:{embed:WebsiteEmbed;context:QrContext;siteVehicle?:Vehicle|null;siteVin?:string|null;notice?:string;returnSite?:{label:string;url:string}}){
 const name=embed.dealerName,assistant=assistantDisplayName(context.assistant);
 const {user,loading}=useAuth();
 const [lang]=useWebsiteChatLanguage(true);
 // A returning signed-in shopper continues their chat; everyone else starts in the inventory. Decided once, so verifying for My Garage never moves the page.
 const [step,setStep]=useState<'browse'|'chat'|null>(null),[picked,setPicked]=useState<Vehicle|null>(null),[store,setStore]=useState<string|null>(null),[inChat,setInChat]=useState(false);
 useEffect(()=>{if(step===null&&!loading)setStep(user?'chat':'browse');},[loading,user,step]);
 const vehicle=picked??siteVehicle;
 const talk=(v:Vehicle)=>{setPicked(v);setInChat(false);setStep('chat');window.scrollTo({top:0});};
 const ctx={...context,dealer:name};
 const chatVehicle=vehicle?{websiteVehicle:{token:vehicle.token,vin:vehicle.vin,title:vehicle.title,...(vehicle.id?{id:vehicle.id}:{})}}:{};
 return <ChatLanguagesProvider languages={embed.languages}><GarageProvider storeToken={store} dealer={name} newTab onAsk={card=>talk({token:card.token,vin:null,title:card.title,photo:card.photo})}>
  {step===null&&<main className="mx-auto max-w-lg p-6"><p role="status" className="text-sm text-muted-foreground">{name} · {assistant}…</p></main>}
  {step!==null&&<div className={step==='browse'?'':'hidden'}><WebsiteBrowse slug={embed.slug} dealer={name} assistant={assistant} initialText={siteVin??''} featuredToken={siteVehicle?.token??null} onStore={t=>setStore(s=>s??t)} onTalk={(v:BrowseVehicle)=>talk(v)} onChat={()=>{setPicked(null);setInChat(false);setStep('chat');window.scrollTo({top:0});}}/></div>}
  {step==='chat'&&<>
   {!inChat&&<div className="mx-auto max-w-6xl px-3 pt-3 sm:px-6"><Button type="button" variant="ghost" className="min-h-11 font-semibold" onClick={()=>setStep('browse')}><ArrowLeft className="size-4 shrink-0"/>{BROWSE_COPY[lang].back}</Button></div>}
   {notice&&!picked&&<p role="status" className="border-b p-4 text-sm">{notice}</p>}
   <QrShopperEntry key={vehicle?.token??'showroom'} entry={{kind:'sign',token:embed.sign,source:'website',...(vehicle?{selected:vehicle.token}:{})}} dealer={name} vehicle={vehicle?.title??'Showroom'} {...(vehicle?.photo?{photo:vehicle.photo}:{})} {...(returnSite?{returnSite}:{})}
    websiteChat={contact=><><Entered onEnter={setInChat}/><DealerQrChat autoStart websiteContact={contact} token={embed.sign} entry="website" context={ctx} selectOnResume={!!picked} {...chatVehicle}/></>}>
    <Entered onEnter={setInChat}/><DealerQrChat token={embed.sign} entry="website" context={ctx} selectOnResume={!!picked} {...chatVehicle}/>
   </QrShopperEntry>
  </>}
 </GarageProvider></ChatLanguagesProvider>;
}
/** Tells the page the verified chat is on screen, where the chat's own Browse tab takes over. */
function Entered({onEnter}:{onEnter:(v:boolean)=>void}){useEffect(()=>{onEnter(true);return()=>onEnter(false);},[onEnter]);return null;}
