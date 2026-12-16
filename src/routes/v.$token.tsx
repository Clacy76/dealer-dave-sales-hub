import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { resolveQr } from "@/lib/qr/resolve.functions";
import { qrVehicleDetails } from "@/lib/qr/vehicle-public.functions";
import { detailLines, PRICE_DISCLOSURE } from "@/lib/qr/vehicle-public-display";
import { CustomerVehicleScreen } from '@/components/dave/CustomerVehicleScreen';
import { QrShopperEntry } from '@/components/consumer/QrShopperEntry';
import { exactVehicleTitle } from '@/lib/consumer/qr-welcome';
import { GuestVisit } from '@/components/traffic/GuestVisit';
import { GarageProvider } from '@/components/garage/Garage';
import { lotGuestPolicy } from '@/lib/traffic/traffic.functions';
import type { GuestPolicy } from '@/lib/traffic/traffic';

export const Route = createFileRoute("/v/$token")({
  validateSearch: z.object({ src: z.string().optional(), ref: z.string().optional() }),
  loaderDeps: ({ search }) => ({ src: search.src, ref: search.ref }),
  loader: async ({ params, deps }) => {
    const r = await resolveQr({ data: { token: params.token, src: deps.src, ref: deps.ref } });
    if (r.target) throw redirect({ href: r.target });
    const details = r.found ? await qrVehicleDetails({ data: { token: params.token } }).catch(() => null) : null;
    // Guest Mode: the store's own setting decides whether this page verifies first (strict) or lets guests chat. Unknown = strict.
    const strict: GuestPolicy = { mode: 'strict', limit: 1 };
    const policy = r.found ? await lotGuestPolicy({ data: { source: 'vehicle_qr', token: params.token } }).catch(() => strict) : strict;
    return { ...r, details, policy };
  },
  head: () => ({ meta: [
    { title: "Vehicle — DealerIQ" }, { name: "description", content: "Vehicle information from your DealerIQ dealership." },
    { property: "og:title", content: "Vehicle — DealerIQ" }, { property: "og:description", content: "Scan to view this vehicle and talk to D.A.V.E." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ], links: [{ rel: "manifest", href: "/take-dave.webmanifest" }] }),
  component: QrFallback,
});

function QrFallback() {
  const r = Route.useLoaderData();
  const { token } = Route.useParams();
  const d = r.details;
  if (r.found) { const screen = <CustomerVehicleScreen dealer={r.dealer} scannedId="scanned" token={token} available={d ? d.available && r.available : r.available}
    details={d ? { lines: detailLines(d), photos: d.photos, disclosure: PRICE_DISCLOSURE } : null}
    vehicles={[{ id: 'scanned', title: d ? [d.title, d.trim].filter(Boolean).join(" ") : r.title || 'Vehicle', price: d?.price ?? null, color: d?.color ?? null, mileage: d?.mileage ?? null, features: d?.options ?? [], ...(d?.photos[0] ? { photo: d.photos[0] } : {}) }]} />;
    return <GuestVisit source="vehicle_qr" token={token} dealer={r.dealer} policy={r.policy} bottomBar>
      <GarageProvider storeToken={token} dealer={r.dealer}>{r.policy.mode === 'strict' ? <QrShopperEntry entry={{kind:'vehicle',token}} dealer={r.dealer} vehicle={d ? exactVehicleTitle(d) : r.title||'Vehicle'} {...(d?.photos[0] ? { photo: d.photos[0] } : {})}>{screen}</QrShopperEntry> : screen}</GarageProvider>
    </GuestVisit>; }
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="font-display text-lg font-extrabold">Dealer<span className="text-primary">IQ</span></p>
        <h1 className="mt-6 text-2xl font-bold">This code isn’t recognised</h1><p className="mt-2 text-muted-foreground">Please ask a sales consultant for help.</p>
      </div>
    </main>
  );
}
