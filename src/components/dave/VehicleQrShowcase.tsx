import { Link } from '@tanstack/react-router';
import { ChevronRight, Gauge, Palette, Tag, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/BrandLogo';
import { PublicVehicleChat } from '@/components/dave/PublicVehicleChat';
import { TakeDaveBar } from '@/components/consumer/TakeDaveBar';
import { VehicleGallery } from '@/components/dave/VehicleGallery';
import { GarageButton, SaveToGarageButton } from '@/components/garage/Garage';

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export type ShowcaseVehicle = { title: string; price: number | null; mileage: number | null; color: string | null; features: string[] };

/** Live customer vehicle QR page. Shows only server-approved public fields (price/photos already gated by public display). */
export function VehicleQrShowcase({ dealer, vehicle, photos, lines, disclosure, available, token }: { dealer: string; vehicle: ShowcaseVehicle; photos: string[]; lines: [string, string][]; disclosure: string | null; available: boolean; token?: string | undefined }) {
  const trim = lines.find(([k]) => k === 'Trim')?.[1] ?? null;
  const rest = lines.filter(([k]) => k !== 'Trim');
  const facts: [typeof Gauge, string, string | null][] = [[Gauge, 'Mileage', vehicle.mileage == null ? null : `${vehicle.mileage.toLocaleString()} mi`], [Palette, 'Exterior', vehicle.color], [Tag, 'Trim', trim]];
  const chatReady = !!token && available;
  return (
    <main className="qr-showroom min-h-screen text-foreground">
      <header className="qr-showroom-masthead">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6"><div className="flex min-w-0 items-center gap-3"><span aria-hidden className="h-10 w-1 shrink-0 rounded-full bg-primary" /><div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">You scanned a vehicle at</p><p className="break-words font-display text-lg font-extrabold uppercase leading-tight tracking-wide sm:text-2xl">{dealer}</p></div></div>
          <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground"><span className="hidden sm:inline">Powered by</span><BrandLogo className="h-5 w-auto sm:h-6" /></div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[1.25fr_1fr] lg:py-8">
        <section className="qr-showroom-card min-w-0 space-y-5 rounded-2xl p-3 sm:p-5" aria-labelledby="vehicle-title">
          <VehicleGallery title={vehicle.title} photos={photos} />
          <div>
            <h1 id="vehicle-title" className="font-display text-2xl font-bold leading-tight sm:text-3xl">{vehicle.title}</h1>
            {vehicle.price != null
              ? <p className="mt-2 font-display text-3xl font-extrabold text-primary">{money(vehicle.price)}<span className="ml-2 align-middle text-xs font-medium text-muted-foreground">listed price</span></p>
              : <p className="mt-2 text-base font-semibold text-muted-foreground">Price available from the dealership</p>}
            {!available && <p role="status" className="mt-2 text-sm font-semibold text-destructive">This vehicle is no longer available. Ask the dealership about alternatives.</p>}
            <div className="mt-3 flex flex-wrap gap-2"><SaveToGarageButton token={token} title={vehicle.title} /><GarageButton /></div>
          </div>
          <dl className="grid grid-cols-3 gap-2">
            {facts.map(([Icon, k, v]) => <div key={k} className="rounded-lg border border-border bg-muted/60 p-3"><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase text-muted-foreground"><Icon className="size-3.5" aria-hidden />{k}</dt><dd className="mt-1 break-words text-sm font-semibold">{v ?? '—'}</dd></div>)}
          </dl>
          <div className="grid gap-2 sm:grid-cols-2 lg:hidden">
            <Button asChild size="lg" className="qr-showroom-cta"><a href="#daive-chat">Talk to D.A.V.E.<ChevronRight className="size-4" /></a></Button>
          </div>
          {chatReady && <Button asChild variant="outline" className="w-full"><a href="#daive-chat">See other vehicles at {dealer}<ChevronRight className="size-4" /></a></Button>}
          {vehicle.features.length > 0 && <div><h2 className="mb-2 text-sm font-semibold">Listed features</h2><ul className="flex flex-wrap gap-2">{vehicle.features.slice(0, 12).map(f => <li key={f} className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{f}</li>)}</ul></div>}
          {rest.length > 0 && <details className="rounded-lg border border-border bg-muted/40 p-4"><summary className="cursor-pointer text-sm font-semibold">Vehicle details</summary><dl className="mt-3 grid grid-cols-2 gap-3 text-sm">{rest.map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl></details>}
          {disclosure && <p className="text-xs text-muted-foreground">{disclosure}</p>}
        </section>
        <aside id="daive-chat" className="min-w-0 scroll-mt-4 lg:sticky lg:top-6 lg:self-start" aria-labelledby="daive-title">
          <div className="qr-showroom-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground"><ShieldCheck className="size-5" aria-hidden /></span><div><h2 id="daive-title" className="font-display text-xl font-bold">Meet D.A.V.E.</h2><p className="text-xs text-muted-foreground">Dealership Automotive Virtual Expert</p></div></div>
            <p className="mt-3 text-sm">Ask about this {vehicle.title}, or tell me what you need and I'll help you explore what's here.</p>
            {chatReady ? <PublicVehicleChat token={token} vehicleTitle={vehicle.title} hasPrice={vehicle.price != null} approvedPhotos={photos} vehiclePrice={vehicle.price} />
              : <p className="mt-5 text-sm text-muted-foreground">Chat isn't available for this vehicle right now. Please ask a member of the dealership team for help.</p>}
          </div>
        </aside>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-2 sm:px-6"><Button asChild variant="link" className="h-auto whitespace-normal text-left"><Link to="/take-dave">Take D.A.V.E. With You — your personal car shortlist<ChevronRight /></Link></Button></div>
      {token && <TakeDaveBar token={token} dealer={dealer} vehicle={vehicle.title} />}
    </main>);
}
