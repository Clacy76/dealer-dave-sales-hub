import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { businessCardUrl } from "@/lib/cards/card-url";

/** Printing uses the permanent card token; it never creates a second card or changes access. */
export function CardQrActions({ token, name, title, dealershipName }: { token: string; name: string; title: string | null; dealershipName: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    let current = true;
    const link = businessCardUrl(token);
    setUrl(link); setQr(null);
    QRCode.toDataURL(link, { margin: 4, width: 512, errorCorrectionLevel: "M" })
      .then(image => { if (current) setQr(image); })
      .catch(() => { if (current) toast.error("The card QR could not be prepared. Reload and try again."); });
    return () => { current = false; };
  }, [token]);

  function printCard() {
    if (!qr) return;
    const popup = window.open("", "_blank", "width=700,height=700");
    if (!popup) { toast.error("Allow the print window to open, then try again."); return; }
    popup.opener = null;
    const doc = popup.document;
    doc.title = `${name} — QR card`;
    const style = doc.createElement("style");
    style.textContent = "body{font-family:Arial,sans-serif;color:#000;background:#fff;text-align:center;margin:24px}main{border:1px solid #000;max-width:360px;margin:auto;padding:24px;break-inside:avoid}img{width:220px;height:220px}p{overflow-wrap:anywhere}small{font-size:10px}@media print{@page{margin:12mm}}";
    doc.head.append(style);
    const main = doc.createElement("main");
    for (const text of [name, title, dealershipName]) {
      if (!text) continue;
      const p = doc.createElement("p"); p.textContent = text; main.append(p);
    }
    const image = doc.createElement("img"); image.alt = `${name}'s card QR code`;
    image.onload = () => { popup.focus(); popup.print(); };
    image.onerror = () => { popup.close(); toast.error("The print image could not load. Try again."); };
    main.append(image);
    const caption = doc.createElement("p"); caption.textContent = "Scan to open my digital card"; main.append(caption);
    const link = doc.createElement("small"); link.textContent = url; main.append(link);
    doc.body.append(main); image.src = qr;
  }
  return <Button size="sm" variant="outline" disabled={!qr} onClick={printCard} aria-label={`Print ${name}'s QR card`}><Printer className="mr-1 size-4" />Print QR card</Button>;
}