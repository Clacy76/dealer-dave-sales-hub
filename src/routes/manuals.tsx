import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Download, Images } from "lucide-react";
import { Button } from "@/components/ui/button";
import sales from "@/assets/manuals/1-Salesperson-Manual.pdf.asset.json";
import manager from "@/assets/manuals/2-Dealership-Owner-Manager-Manual.pdf.asset.json";
import inventory from "@/assets/manuals/3-Inventory-Manager-Manual.pdf.asset.json";
import customer from "@/assets/manuals/5-Customer-Screens-Guide.pdf.asset.json";
import shots from "@/assets/manuals/DealerIQ-Screenshots.zip.asset.json";

export const Route = createFileRoute("/manuals")({
  head: () => ({
    meta: [
      { title: "Tools & Manuals · DealerIQ Platform" },
      { name: "description", content: "Download DealerIQ user manuals and screenshots for salespeople, managers, inventory and customer screens." },
      { property: "og:title", content: "Tools & Manuals · DealerIQ Platform" },
      { property: "og:description", content: "DealerIQ user manuals and screenshots." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Manuals,
});

const items = [
  { title: "Salesperson Manual", desc: "Daily work: handoffs, leads, calendar, inventory and your digital card.", url: sales.url, icon: BookOpen },
  { title: "Dealership Owner & Manager Manual", desc: "Dashboard, team, deals, offers, marketing and settings.", url: manager.url, icon: BookOpen },
  { title: "Inventory Manager Manual", desc: "Imports, vehicle records, stickers, QR codes and printing.", url: inventory.url, icon: BookOpen },
  { title: "Customer Screens Guide", desc: "What customers see when they scan a QR code and talk to Dave.", url: customer.url, icon: BookOpen },
  { title: "Screenshots (ZIP)", desc: "All screen pictures used in these manuals.", url: shots.url, icon: Images },
];

function Manuals() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-6 py-6">
        <Link to="/" className="font-display text-xl font-extrabold tracking-tight">
          Dealer<span className="text-primary">IQ</span>
        </Link>
        <Button asChild variant="outline"><Link to="/app">Open workspace</Link></Button>
      </header>
      <main className="mx-auto max-w-4xl px-6 pb-16">
        <h1 className="text-3xl font-semibold">Tools &amp; Manuals</h1>
        <p className="mt-2 text-muted-foreground">Open or download a guide for your role.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {items.map((i) => (
            <a key={i.title} href={i.url} target="_blank" rel="noreferrer" className="group rounded-lg border bg-card p-5 transition hover:border-primary">
              <i.icon className="mb-3 size-6 text-primary" />
              <h2 className="font-semibold">{i.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{i.desc}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary"><Download className="size-4" /> Open</span>
            </a>
          ))}
        </div>
      </main>
    </div>
  );
}
