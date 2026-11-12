import { useState } from "react";
import { Download, ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { directDeliveryInstructions } from "@/lib/feeds/direct";

export function DirectFeedSetup({ dealershipId }: { dealershipId: string }) {
  const [error, setError] = useState("");
  function download() {
    try {
      const url = URL.createObjectURL(new Blob([directDeliveryInstructions("")], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = "DealerIQ-direct-delivery-preparation.txt"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setError("");
    } catch { setError("Delivery instructions could not be downloaded."); }
  }
  return <section className="mb-8 min-w-0 space-y-4 border-y py-6" aria-label="Direct inventory delivery">
    <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl font-semibold">Direct inventory delivery</h2><span className="text-sm text-warning">Prepared · Not accepting deliveries</span></div>
    <dl className="grid gap-4 text-sm sm:grid-cols-3">
      <div><dt className="text-muted-foreground">Delivery</dt><dd>Signed HTTPS · No Drive folder</dd></div>
      <div><dt className="text-muted-foreground">Dealer credentials</dt><dd>Not provisioned for this request</dd></div>
      <div><dt className="text-muted-foreground">Inventory & legacy FTP</dt><dd>Unchanged</dd></div>
    </dl>
    <p className="text-sm text-muted-foreground">Dedicated dealer authorization, private CSV staging and validated updates are required before activation. SFTP requires a separately approved receiving service.</p>
    <div className="flex flex-wrap gap-3"><Button asChild variant="outline"><Link to="/d/$dealershipId/onboarding" params={{ dealershipId }}><ArrowRight />Prepare authorization</Link></Button><Button variant="outline" onClick={download}><Download />Provider instructions · Draft</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}