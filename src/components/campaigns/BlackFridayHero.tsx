import { ArrowRight, MessageCircle, QrCode, Users, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BLACK_FRIDAY_INQUIRY } from '@/lib/campaigns/black-friday';
import showroom from '@/assets/editorial-showroom.jpg';

export function BlackFridayHero() {
  return <>
    <main className="black-friday-hero">
      <img className="black-friday-showroom" src={showroom} alt="Illustrative premium automotive showroom, not dealership inventory" width={1920} height={1024}/>
      <div className="relative mx-auto grid w-full max-w-6xl gap-8 px-6 py-10 lg:grid-cols-2 lg:py-16">
        <div className="min-w-0">
          <p className="black-friday-eyebrow mb-5 text-sm font-semibold uppercase">Black Friday · DealerIQ</p>
          <h1 className="max-w-xl text-4xl font-bold leading-tight sm:text-5xl">50% off<br/>DealerIQ setup</h1>
          <p className="mt-5 text-lg font-semibold">For new dealerships through November 30</p>
          <p className="black-friday-muted mt-3 max-w-md text-xl">Put D.A.I.V.E. on your website and on the lot</p>
          <Button asChild size="lg" className="black-friday-cta mt-7 h-auto min-h-12 w-full whitespace-normal sm:w-auto"><a href={BLACK_FRIDAY_INQUIRY}>Claim Black Friday Offer <ArrowRight className="shrink-0"/></a></Button>
          <p className="black-friday-muted mt-4 text-sm">Eligible plans only. Standard monthly pricing applies.</p>
          <p className="black-friday-muted mt-2 max-w-md text-xs">Manual offer confirmation required. No payment is taken here. The inquiry form is currently unconnected; submitting it does not reserve the offer.</p>
        </div>
        <div className="black-friday-chat-stage flex items-end justify-end lg:pt-28">
          <article aria-label="Illustrative D.A.I.V.E. vehicle conversation" className="black-friday-chat w-full max-w-sm rounded-lg border p-5">
            <div className="flex items-center gap-3 border-b border-border pb-3"><Sparkles className="size-5 text-primary"/><div><p className="font-semibold">D.A.I.V.E.</p><p className="text-xs text-muted-foreground">Dealer AI Virtual Expert</p></div><span className="ml-auto text-xs text-muted-foreground">Illustration</span></div>
            <p className="mt-4 text-xs font-semibold uppercase text-muted-foreground">Vehicle conversation</p>
            <p className="mt-3 ml-8 rounded-md bg-secondary p-3 text-sm text-secondary-foreground">Can you walk me around this vehicle?</p>
            <p className="mt-3 border-l-2 border-primary pl-3 text-sm">Absolutely. What matters most to you—daily driving, passengers, or cargo space?</p>
            <p className="mt-5 border-t border-border pt-3 text-xs text-muted-foreground">Sample conversation · not a live shopper session</p>
          </article>
        </div>
      </div>
    </main>
    <section aria-label="DealerIQ campaign capabilities" className="mx-auto grid max-w-6xl gap-6 px-6 py-8 sm:grid-cols-3">
      {[{Icon:MessageCircle,title:'Website chat',text:'Start the conversation on your dealership website.'},{Icon:QrCode,title:'Vehicle QR codes',text:'Connect shoppers with the vehicle in front of them.'},{Icon:Users,title:'Sales handoffs',text:'Bring your team into the conversation.'}].map(({Icon,title,text})=><div key={title} className="flex min-w-0 gap-3"><Icon className="mt-1 size-5 shrink-0 text-primary"/><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{text}</p></div></div>)}
    </section>
    <section aria-label="Setup offer reminder" className="border-y border-border bg-muted">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">One-time setup · Black Friday</h2><p className="mt-1 text-sm text-muted-foreground">50% off eligible setup for new dealerships through November 30. Standard monthly pricing applies.</p><a href="https://dealeriq.co/pricing" className="mt-2 inline-block text-sm text-primary underline">View standard setup fees and plans</a></div><Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal"><a href={BLACK_FRIDAY_INQUIRY}>Claim Black Friday Offer <ArrowRight/></a></Button></div>
    </section>
  </>;
}