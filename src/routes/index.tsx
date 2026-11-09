import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import showroom from "@/assets/editorial-showroom.jpg";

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
      </main>
    </div>
  );
}
