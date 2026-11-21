import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { resolveQr } from "@/lib/qr/resolve.functions";
import { qrVehicleDetails } from "@/lib/qr/vehicle-public.functions";
import { detailLines, PRICE_DISCLOSURE } from "@/lib/qr/vehicle-public-display";
import { CustomerVehicleScreen } from '@/components/dave/CustomerVehicleScreen';
import { QrShopperEntry } from '@/components/consumer/QrShopperEntry';
import { exactVehicleTitle } from '@/lib/consumer/qr-welcome';

export const Route = createFileRoute("/v/$token")({
  validateSearch: z.object({ src: z.string().optional(), ref: z.string().optional() }),
  loaderDeps: ({ search }) => ({ src: search.src, ref: search.ref }),
  loader: async ({ params, deps }) => {
    const r = await resolveQr({ data: { token: params.token, src: deps.src, ref: deps.ref } });
    if (r.target) throw redirect({ href: r.target });
    const details = r.found ? await qrVehicleDetails({ data: { token: params.token } }).catch(() => null) : null;
    return { ...r, details };
  },
  head: () => ({ meta: [
    { title: "Vehicle — DealerIQ" }, { name: "description", content: "Vehicle information from your DealerIQ dealership." },
    { property: "og:title", content: "Vehicle — DealerIQ" }, { property: "og:description", content: "Scan to view this vehicle and talk to D.A.I.V.E." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ], links: [{ rel: "manifest", href: "/take-dave.webmanifest" }] }),
  component: QrFallback,
});

function QrFallback() {
  const r = Route.useLoaderData();
  const { token } = Route.useParams();
  const d = r.details;
  if (r.found) return <QrShopperEntry entry={{kind:'vehicle',token}} dealer={r.dealer} vehicle={d ? exactVehicleTitle(d) : r.title||'Vehicle'} {...(d?.photos[0] ? { photo: d.photos[0] } : {})}><CustomerVehicleScreen dealer={r.dealer} scannedId="scanned" token={token} available={d ? d.available && r.available : r.available}
    details={d ? { lines: detailLines(d), photos: d.photos, disclosure: PRICE_DISCLOSURE } : null}
    vehicles={[{ id: 'scanned', title: d ? [d.title, d.trim].filter(Boolean).join(" ") : r.title || 'Vehicle', price: d?.price ?? null, color: d?.color ?? null, mileage: d?.mileage ?? null, features: d?.options ?? [], ...(d?.photos[0] ? { photo: d.photos[0] } : {}) }]} /></QrShopperEntry>;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="font-display text-lg font-extrabold">Dealer<span className="text-primary">IQ</span></p>
        <h1 className="mt-6 text-2xl font-bold">This code isn’t recognised</h1><p className="mt-2 text-muted-foreground">Please ask a sales consultant for help.</p>
      </div>
    </main>
  );
}
