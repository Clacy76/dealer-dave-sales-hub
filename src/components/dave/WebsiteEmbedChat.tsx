import {useEffect,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {DealerQrChat} from '@/components/dave/DealerQrChat';
import {QrShopperEntry} from '@/components/consumer/QrShopperEntry';
import {Button} from '@/components/ui/button';
import {websiteEmbedVehicle} from '@/lib/dave/website-embed.functions';
import {embedChatUrl,trustedWebsiteMessage,type WebsiteEmbed} from '@/lib/dave/website-embed';
import {ChatLanguagesProvider} from '@/lib/dave/website-chat-i18n';
import type {QrContext} from '@/lib/dave/qr.functions';
type Vehicle={id:string;token:string;vin:string|null;title:string};
/** One reviewed website embed: accepts context only from its own origin(s)/dealer and matches VINs only in that store. */
export function WebsiteEmbedChat({embed,context}:{embed:WebsiteEmbed;context:QrContext|null}){
 const match=useServerFn(websiteEmbedVehicle);const name=embed.dealerName;
 const [origin,setOrigin]=useState<string|null>(null),[vehicle,setVehicle]=useState<Vehicle|null>(null),[notice,setNotice]=useState('');
 useEffect(()=>{
  let active=true,latest=0;
  const receive=async(event:MessageEvent)=>{
   if(event.source!==window.parent)return;
   const incoming=trustedWebsiteMessage(event.origin,event.data,embed.slug);if(!incoming)return;
   const n=++latest;setOrigin(event.origin);setVehicle(null);setNotice('');
   if(!incoming.vin)return;
   try{const v=await match({data:{slug:embed.slug,vin:incoming.vin}});if(active&&n===latest){setVehicle(v);setNotice(v?'':`This website vehicle could not be matched to current public ${name} inventory. D.A.I.V.E. can still help with the store’s available cars.`);}}catch{if(active&&n===latest)setNotice(`Vehicle context is unavailable. You can still talk with ${name}’s D.A.I.V.E.`);}
  };
  window.addEventListener('message',receive);
  // Ask each approved origin; the browser delivers only to the actual parent's origin.
  for(const o of embed.origins)window.parent.postMessage({type:'dealeriq:ready'},o);
  return()=>{active=false;window.removeEventListener('message',receive);};
 },[match,embed]);
 const url=embedChatUrl(embed,typeof window==='undefined'?undefined:window.location.origin);
 if(!origin||!context)return <main className="mx-auto max-w-lg p-6"><h1 className="text-xl font-bold">{name} · D.A.I.V.E.</h1><p className="my-4 text-muted-foreground">{context?`Chat is available from ${name}’s official website or in a separate window.`:`Website chat is temporarily unavailable. Please contact ${name} directly.`}</p><Button asChild variant="outline"><a href={url} target="_blank" rel="noopener noreferrer">Open {name} chat</a></Button></main>;
 const ctx={...context,dealer:name};
 return <ChatLanguagesProvider languages={embed.languages}>{notice&&<p role="status" className="border-b p-4 text-sm">{notice}</p>}<QrShopperEntry entry={{kind:'sign',token:embed.sign,source:'website',...(vehicle?{selected:vehicle.token}:{})}} dealer={name} vehicle={vehicle?.title??'Showroom'} websiteChat={contact=><DealerQrChat autoStart websiteContact={contact} token={embed.sign} entry="website" context={ctx} {...(vehicle?{websiteVehicle:vehicle}:{})}/>}><DealerQrChat token={embed.sign} entry="website" context={ctx} {...(vehicle?{websiteVehicle:vehicle}:{})}/></QrShopperEntry></ChatLanguagesProvider>;
}
