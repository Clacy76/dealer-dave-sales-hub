import {ArrowRight} from 'lucide-react';
import {BrandLogo} from '@/components/BrandLogo';
import {Button} from '@/components/ui/button';
import {PolicyLinks} from '@/components/legal/PolicyLinks';
import {ASSISTANT_NAME,ASSISTANT_DESCRIPTION} from '@/lib/assistant-brand';
import {RICHARDSON_WORDMARK} from '@/lib/qr/showroom-brand';

/** Approved text fallback: no unverified VW roundel or sign mockup. */
export function RichardsonHeader({assistant,test,compact=false}:{assistant:string;test:boolean;compact?:boolean}) {
 return <header className={`vw-showroom-header ${compact?'vw-showroom-header-compact':''}`}>
  <p className="vw-showroom-wordmark">{RICHARDSON_WORDMARK}</p>
  <h1 className="vw-showroom-title"><span>Meet</span><span>{assistant}</span></h1>
  {assistant===ASSISTANT_NAME&&<p className="vw-showroom-expert">{ASSISTANT_DESCRIPTION}</p>}
  <p className="vw-showroom-subtitle">Your Volkswagen shopping assistant</p>
  {test&&<p className="mt-2 text-sm font-semibold">TEST CHAT</p>}
 </header>;
}

export function RichardsonWelcome({assistant,busy,onStart,copy}:{assistant:string;busy:boolean;onStart:()=>void;copy?:{welcome:(d:string)=>string;intro:string;start:string;starting:string;note:string}}) {
 return <section className="vw-showroom-welcome">
  <h2 className="font-display text-3xl font-bold leading-tight">{copy?copy.welcome(RICHARDSON_WORDMARK):`Welcome to ${RICHARDSON_WORDMARK}!`}</h2>
  <p className="mt-4 text-base leading-relaxed">{copy?copy.intro:`I’m ${assistant}, your Volkswagen shopping assistant. Have a vehicle in mind? Tell me what caught your eye, or tell me what you need and I’ll help you explore what’s here.`}</p>
  <Button className="vw-showroom-start mt-6 min-h-12 w-full text-base" disabled={busy} onClick={onStart}>{busy?(copy?.starting??'Starting chat…'):(copy?.start??'Start chat')}<ArrowRight className="shrink-0"/></Button>
  <div className="vw-showroom-signature"><p className="text-sm font-semibold">{RICHARDSON_WORDMARK}</p><span className="text-xs">Powered by DealerIQ</span><BrandLogo plate className="max-w-full"/></div>
  <div className="vw-showroom-disclosure"><p className="text-xs leading-relaxed">{copy?copy.note:`${assistant} is an AI inventory assistant, not a person. A scan does not create a lead. Contact details are optional until you choose to request team follow-up. Do not share private service, credit or payment records.`}</p><PolicyLinks/></div>
 </section>;
}