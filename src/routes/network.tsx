import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { NetworkJoin } from "@/components/network/NetworkJoin";
import { bridgeParams } from "@/lib/network/network";

type Search = { ref?: string; v?: string; listing?: string; back?: string };
export const Route = createFileRoute("/network")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const b = bridgeParams(s);
    return { ...(b.ref ? { ref: b.ref } : {}), ...(b.v ? { v: b.v } : {}), ...(b.listing ? { listing: b.listing } : {}), ...(b.back ? { back: b.back } : {}) };
  },
  head: () => ({ meta: [
    { title: "DealerIQ Network — a free car-shopping benefit for employees" },
    { name: "description", content: "Free car-shopping tools employers can share with their teams. Save cars privately and compare them at your own pace." },
    { property: "og:title", content: "DealerIQ Network" }, { property: "og:description", content: "Free car-shopping tools employers can share with their teams." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: NetworkPage,
});

function NetworkPage() {
  const s = Route.useSearch();
  const bridge = bridgeParams(s);
  return <div className="min-h-screen bg-background text-foreground">
    <main className="mx-auto w-full max-w-2xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <p className="font-display text-2xl font-extrabold italic tracking-tight">Dealer IQ</p>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">The DealerIQ Network</h1>
        <p className="text-base text-muted-foreground">Free for shoppers and employers. No pressure. Take your time.</p>
      </header>
      <ClientOnly fallback={<p role="status" className="text-sm text-muted-foreground">Loading…</p>}><NetworkJoin bridge={bridge} /></ClientOnly>
    </main>
  </div>;
}
