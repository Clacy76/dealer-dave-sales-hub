import { createFileRoute } from "@tanstack/react-router";
import { Lock } from "lucide-react";

export const Route = createFileRoute("/stips/$token")({
  head: () => ({ meta: [
    { title: "Document intake unavailable — DealerIQ" }, { name: "description", content: "DealerIQ document intake is temporarily unavailable pending security and legal review." },
    { property: "og:title", content: "Document intake unavailable — DealerIQ" }, { property: "og:description", content: "Contact your dealership directly; do not submit documents through this page." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: Portal,
});

function Portal() {
  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-10">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary"><Lock className="size-4" />Private upload link</p>
      <h1 className="mt-4 font-display text-3xl font-semibold">Document uploads are unavailable</h1>
      <p role="status" className="mt-4 text-muted-foreground">This link cannot be used right now. Please contact your dealership directly. Do not send sensitive documents through this page.</p>
    </main>
  );
}
