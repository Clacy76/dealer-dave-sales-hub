import {createFileRoute} from '@tanstack/react-router';
import {useEffect,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {DealerQrChat} from '@/components/dave/DealerQrChat';
import {QrShopperEntry} from '@/components/consumer/QrShopperEntry';
import {Button} from '@/components/ui/button';
import {hilineWebsiteContext,hilineWebsiteVehicle} from '@/lib/dave/website-embed.functions';
import {HILINE_WEBSITE_ORIGIN,HILINE_EMBED_SIGN,HILINE_CHAT_URL,trustedWebsiteMessage} from '@/lib/dave/website-embed';
export const Route=createFileRoute('/embed/hiline')({
 loader:()=>hilineWebsiteContext(),
 head:()=>({meta:[{title:'Hi Line Motors · D.A.I.V.E.'},{name:'description',content:'Hi Line Motors dealership inventory chat with optional consented team follow-up.'},{property:'og:title',content:'Hi Line Motors · D.A.I.V.E.'},{property:'og:description',content:'Hi Line Motors first-party dealership chat.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'},{name:'robots',content:'noindex, nofollow'},{name:'referrer',content:'no-referrer'}]}),component:WebsiteChat,
});
function WebsiteChat(){
 const context=Route.useLoaderData();const match=useServerFn(hilineWebsiteVehicle);
 const [trusted,setTrusted]=useState(false),[vehicle,setVehicle]=useState<{id:string;token:string;vin:string|null;title:string}|null>(null),[notice,setNotice]=useState('');
 useEffect(()=>{
  let active=true;
  const receive=async(event:MessageEvent)=>{
   if(event.source!==window.parent)return;
   const incoming=trustedWebsiteMessage(event.origin,event.data);if(!incoming)return;
   setTrusted(true);setVehicle(null);
   if(!incoming.vin)return;
   try{const v=await match({data:{vin:incoming.vin}});if(active){setVehicle(v);setNotice(v?'':'This website vehicle could not be matched to current public Hi Line inventory. D.A.I.V.E. can still help with the store’s available cars.');}}catch{if(active)setNotice('Vehicle context is unavailable. You can still talk with Hi Line’s D.A.I.V.E.');}
  };
  window.addEventListener('message',receive);window.parent.postMessage({type:'dealeriq:ready'},HILINE_WEBSITE_ORIGIN);
  return()=>{active=false;window.removeEventListener('message',receive);};
 },[match]);
 if(!trusted||!context)return <main className="mx-auto max-w-lg p-6"><h1 className="text-xl font-bold">Hi Line Motors · D.A.I.V.E.</h1><p className="my-4 text-muted-foreground">{context?'Chat is available from Hi Line’s official website or in a separate window.':'Website chat is temporarily unavailable. Please contact Hi Line Motors directly.'}</p><Button asChild variant="outline"><a href={HILINE_CHAT_URL} target="_blank" rel="noopener noreferrer">Open Hi Line chat</a></Button></main>;
 return <QrShopperEntry entry={{kind:'sign',token:HILINE_EMBED_SIGN,source:'website',...(vehicle?{selected:vehicle.token}:{})}} dealer="Hi Line Motors" vehicle={vehicle?.title??'Showroom'} returnSite={{label:'Hi Line Motors',url:HILINE_WEBSITE_ORIGIN}}>{notice&&<p role="status" className="border-b p-4 text-sm">{notice}</p>}<DealerQrChat token={HILINE_EMBED_SIGN} entry="website" context={{...context,dealer:'Hi Line Motors'}} {...(vehicle?{websiteVehicle:vehicle}:{})}/></QrShopperEntry>;
}