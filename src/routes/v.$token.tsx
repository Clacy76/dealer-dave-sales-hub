import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { resolveQr } from "@/lib/qr/resolve.functions";
import { CustomerVehicleScreen } from '@/components/dave/CustomerVehicleScreen';

export const Route = createFileRoute("/v/$token")({
  validateSearch: z.object({ src: z.string().optional(), ref: z.string().optional() }),
  loaderDeps: ({ search }) => ({ src: search.src, ref: search.ref }),
  loader: async ({ params, deps }) => {
    const r = await resolveQr({ data: { token: params.token, src: deps.src, ref: deps.ref } });
    if (r.target) throw redirect({ href: r.target });
    return r;
  },
  head: () => ({ meta: [
    { title: "Vehicle — DealerIQ" }, { name: "description", content: "Vehicle information from your DealerIQ dealership." },
    { property: "og:title", content: "Vehicle — DealerIQ" }, { property: "og:description", content: "Scan to view this vehicle and talk to Dave." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: QrFallback,
});

function QrFallback() {
  const r = Route.useLoaderData();
  if(r.found)return <CustomerVehicleScreen dealer={r.dealer} scannedId="scanned" available={r.available} vehicles={[{id:'scanned',title:r.title||'Vehicle',price:null,color:null,mileage:null,features:[]}]}/>;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="font-display text-lg font-extrabold">Dealer<span className="text-primary">IQ</span></p>
        {!r.found ? (
          <><h1 className="mt-6 text-2xl font-bold">This code isn’t recognised</h1><p className="mt-2 text-muted-foreground">Please ask a sales consultant for help.</p></>
        ) : !r.available ? (
          <><h1 className="mt-6 text-2xl font-bold">{r.title || "This vehicle"} is no longer available</h1><p className="mt-2 text-muted-foreground">Ask {r.dealer} about similar vehicles.</p></>
        ) : (
          <><h1 className="mt-6 text-2xl font-bold">{r.title || "Vehicle"}</h1><p className="mt-2 text-muted-foreground">{r.dealer} is finishing this vehicle’s online page. A consultant can help you right now.</p></>
        )}
      </div>
    </main>
  );
}
