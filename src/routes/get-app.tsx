import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, LogIn, MessageSquare, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { BrandLogo } from "@/components/BrandLogo";

export const Route = createFileRoute("/get-app")({
  head: () => ({
    meta: [
      { title: "Get the DealerIQ App — Install on your phone" },
      { name: "description", content: "Install the DealerIQ dealership app on your phone, then sign in with your existing DealerIQ login to scan VINs and talk to D.A.I.V.E." },
      { property: "og:title", content: "Get the DealerIQ App" },
      { property: "og:description", content: "Add DealerIQ to your home screen and sign in with your dealership login." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#182331" },
      { name: "apple-mobile-web-app-title", content: "DealerIQ" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
    ],
    links: [{ rel: "manifest", href: "/manifest.webmanifest" }],
  }),
  component: GetApp,
});

function GetApp() {
  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-8">
      <BrandLogo />
      <h1 className="mt-6 font-display text-3xl font-bold">Get the DealerIQ app</h1>
      <p className="mt-2 text-muted-foreground">For dealership staff. Install it on your phone, then sign in with the same DealerIQ email and password you already use. No new account.</p>

      <section aria-labelledby="install" className="mt-6 space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 id="install" className="flex items-center gap-2 font-semibold"><Smartphone className="size-5" />Install</h2>
        <InstallAppButton label="Install DealerIQ" />
        <details className="text-sm"><summary className="cursor-pointer font-medium">iPhone / iPad steps</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5"><li>Open this page in <b>Safari</b> (other iPhone browsers may not offer it).</li><li>Tap the <b>Share</b> button (square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open DealerIQ from your home screen.</li></ol></details>
        <details className="text-sm"><summary className="cursor-pointer font-medium">Android steps</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5"><li>Open this page in <b>Chrome</b>.</li><li>Tap <b>Install DealerIQ</b> above, or the ⋮ menu → <b>Install app</b> / <b>Add to Home screen</b>.</li></ol></details>
        <details className="text-sm"><summary className="cursor-pointer font-medium">Computer</summary>
          <p className="mt-2">In Chrome or Edge, use the install icon in the address bar. Or just bookmark this site — it works the same in the browser.</p></details>
        <p className="text-xs text-muted-foreground">This is a web app added to your home screen, not an App Store or Google Play download. It needs an internet connection and updates automatically.</p>
      </section>

      <section className="mt-4 space-y-2 rounded-lg border border-border bg-card p-4 text-sm">
        <h2 className="font-semibold">After you sign in</h2>
        <p className="flex gap-2"><Camera className="size-4 shrink-0" />Scan a VIN with your camera (allow camera access when asked), or type it if the camera isn't available.</p>
        <p className="flex gap-2"><MessageSquare className="size-4 shrink-0" />Ask D.A.I.V.E. by voice or text — if the microphone is blocked, typing still works.</p>
      </section>

      <Button asChild className="mt-6 h-12 w-full"><Link to="/auth"><LogIn />Sign in with your DealerIQ login</Link></Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">Shopping for a car? <Link to="/take-dave" className="underline">Take D.A.I.V.E. With You</Link> is the shopper app.</p>
    </main>
  );
}
