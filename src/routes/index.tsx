import { createFileRoute, Link } from "@tanstack/react-router";
import { BrandLogo } from "@/components/BrandLogo";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import showroom from "@/assets/editorial-showroom.jpg";
import { useEffect, useState } from 'react';
import { blackFridayActive } from '@/lib/campaigns/black-friday';
import { BlackFridayHero } from '@/components/campaigns/BlackFridayHero';

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "DealerIQ Platform — Dealership operations powered by D.A.I.V.E." },
      { name: "description", content: "Inventory, permanent vehicle QR codes, consultant cards, and D.A.I.V.E., the bilingual AI sales agent, in one dealership workspace." },
      { property: "og:title", content: "DealerIQ Platform" },
      { property: "og:description", content: "Scan a vehicle, talk with D.A.I.V.E., connect with a consultant, and move through the road to a sale." },
    ],
  }),
  component: Index,
});

function Index() {
  const { user } = useAuth();
  const [campaign, setCampaign] = useState(false);
  useEffect(()=>{
    const update=()=>setCampaign(blackFridayActive());update();
    const timer=window.setInterval(update,1000);
    window.addEventListener('focus',update);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update);};
  },[]);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <BrandLogo plate className="[&_img]:h-5 sm:[&_img]:h-8" />
        <div className="flex gap-2"><Button asChild variant="outline"><Link to="/manuals" search={{}}>Tools &amp; Manuals</Link></Button><Button asChild variant="default">
          <Link to={user ? "/app" : "/auth"}>{user ? "Open workspace" : "Sign in"}</Link>
        </Button></div>
      </header>
      {campaign ? <BlackFridayHero/> : <main className="editorial-public-hero px-6">
        <img src={showroom} alt="Illustrative automotive showroom" width={1920} height={1024} /><div className="mx-auto w-full max-w-6xl"><div className="editorial-public-copy"><p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-sidebar-primary">Staging · development environment</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight md:text-5xl">
          DealerIQ Platform
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-sidebar-foreground">
          Your showroom. Your customers. One connected working day.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild size="lg">
            <Link to={user ? "/app" : "/auth"}>
              Get started <ArrowRight />
            </Link>
          </Button>
        </div>
        <p className="mt-8 text-xs">Illustrative showroom image · not live dealership inventory</p>
        </div></div>
      </main>}
      <section className="mx-auto grid max-w-6xl gap-8 px-6 py-12 md:grid-cols-[1fr_2fr]"><h2 className="text-2xl font-semibold">From the vehicle<br />to the next conversation.</h2><div className="space-y-4 text-muted-foreground"><p>Keep inventory details, customer context and the next action together. Open your workspace to work with your dealership’s records.</p><p className="text-sm">Inventory &amp; Print / Customer conversations / Deal desk</p><p className="text-xs">Development preview. Connected-provider features require configuration; this page does not replace DealerIQ.co.</p></div></section>
    </div>
  );
}
