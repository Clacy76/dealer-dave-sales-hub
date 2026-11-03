import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, QrCode, MessageSquareText, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "DealerIQ Platform — Dealership operations powered by Dave" },
      { name: "description", content: "Inventory, permanent vehicle QR codes, consultant cards, and Dave, the bilingual AI sales agent, in one dealership workspace." },
      { property: "og:title", content: "DealerIQ Platform" },
      { property: "og:description", content: "Scan a vehicle, talk with Dave, connect with a consultant, and move through the road to a sale." },
    ],
  }),
  component: Index,
});

function Index() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-hero text-sidebar-accent-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-xl font-extrabold tracking-tight">
          Dealer<span className="text-sidebar-primary">IQ</span> <span className="font-medium text-sidebar-foreground">Platform</span>
        </span>
        <Button asChild variant="default">
          <Link to={user ? "/app" : "/auth"}>{user ? "Open workspace" : "Sign in"}</Link>
        </Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-sidebar-primary">Staging · development environment</p>
        <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.05] md:text-6xl">
          Scan the vehicle. Talk with Dave. Close the deal.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-sidebar-foreground">
          The operational DealerIQ application: inventory, permanent QR codes, consultant workspaces, and Dave, your bilingual AI sales agent.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild size="lg">
            <Link to={user ? "/app" : "/auth"}>
              Get started <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="mt-20 grid gap-4 md:grid-cols-3">
          {[
            { icon: Gauge, t: "Dealership workspace", d: "Inventory, leads, appointments, deals, and your team." },
            { icon: QrCode, t: "Permanent QR codes", d: "Every vehicle keeps its code through price and photo changes." },
            { icon: MessageSquareText, t: "Dave", d: "Vehicle-aware answers in English and Spanish, with staff handoff." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-6">
              <Icon className="mb-4 size-6 text-sidebar-primary" />
              <h3 className="text-lg font-bold">{t}</h3>
              <p className="mt-1 text-sm text-sidebar-foreground">{d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
