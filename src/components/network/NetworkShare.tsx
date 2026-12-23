import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { shareLink } from "@/lib/network/network";

/** An approved organization's own share link: copy it, or print its QR code. The code is the opaque one the database issued on approval. */
export function NetworkShare({ code, name, qr = true }: { code: string; name: string; qr?: boolean }) {
  const [url, setUrl] = useState(""), [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const link = shareLink(window.location.origin, code);
    setUrl(link); setImage(null);
    if (qr) QRCode.toDataURL(link, { margin: 4, width: 512, errorCorrectionLevel: "M" }).then((i) => { if (current) setImage(i); }).catch(() => { if (current) toast.error("The QR code could not be prepared. Reload and try again."); });
    return () => { current = false; };
  }, [code, qr]);
  async function copy() { try { await navigator.clipboard.writeText(url); toast.success("Link copied."); } catch { toast.error("Copy did not work. Select the link and copy it."); } }
  function print() {
    if (!image) return;
    const popup = window.open("", "_blank", "width=700,height=700");
    if (!popup) { toast.error("Allow the print window to open, then try again."); return; }
    popup.opener = null;
    const doc = popup.document; doc.title = `${name} — DealerIQ employee link`;
    const style = doc.createElement("style");
    style.textContent = "body{font-family:Arial,sans-serif;color:#000;background:#fff;text-align:center;margin:24px}main{border:1px solid #000;max-width:380px;margin:auto;padding:24px;break-inside:avoid}img{width:240px;height:240px}p{overflow-wrap:anywhere}small{font-size:11px}@media print{@page{margin:12mm}}";
    doc.head.append(style);
    const main = doc.createElement("main");
    const add = (tag: string, text: string) => { const e = doc.createElement(tag); e.textContent = text; main.append(e); };
    add("p", name); add("p", "Free car-shopping tools for employees. Scan to open DealerIQ.");
    const img = doc.createElement("img"); img.alt = `${name} DealerIQ link QR code`;
    img.onload = () => { popup.focus(); popup.print(); };
    img.onerror = () => { popup.close(); toast.error("The print image could not load. Try again."); };
    main.append(img); add("p", url); add("small", "Optional. Your employer never sees who used this link.");
    doc.body.append(main); img.src = image;
  }
  return <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
    <div className="min-w-0 space-y-2">
      <p className="break-all font-mono text-xs" data-testid="network-share-link">{url}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-9" onClick={() => void copy()}><Copy />Copy link</Button>
        {qr && <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-9" disabled={!image} onClick={print}><Printer />Print QR code</Button>}
      </div>
    </div>
    {qr && (image ? <img src={image} alt={`QR code for ${name}'s DealerIQ link`} className="size-32 rounded bg-white p-1" /> : <div role="status" className="grid size-32 place-items-center rounded border border-border text-xs text-muted-foreground">Preparing QR…</div>)}
  </div>;
}
