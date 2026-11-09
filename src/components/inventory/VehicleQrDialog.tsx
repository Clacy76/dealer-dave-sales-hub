import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { QrCode, Download, Printer, Copy, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { vehicleQrState } from "@/lib/qr/vehicle-qr";
import { DEFAULT_STICKER, quickStickerHtml } from "@/lib/qr/quick-sticker";
import { Input } from "@/components/ui/input";

type V = { public_token: string | null; year: number | null; make: string | null; model: string | null; trim_level?: string | null; stock_number: string | null; vin: string | null; price?: number | null };

export function VehicleQrDialog({ vehicle, dealerName, size = "sm", label = "Generate QR" }: { vehicle: V; dealerName?: string | undefined; size?: "sm" | "default"; label?: string }) {
  const [open, setOpen] = useState(false);
  const [img, setImg] = useState<string | null>(null);
  const [labelWidth, setLabelWidth] = useState(DEFAULT_STICKER.width);
  const [labelHeight, setLabelHeight] = useState(DEFAULT_STICKER.height);
  const [showPrice, setShowPrice] = useState(false);
  const state = vehicleQrState(vehicle.public_token);
  const title = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim_level].filter(Boolean).join(" ") || "Vehicle";
  const url = state.kind === "ready" ? state.url : null;

  useEffect(() => {
    if (!open || !url) { setImg(null); return; }
    let active = true;
    QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 4, width: 1024, color: { dark: "#000000", light: "#ffffff" } }).then(image => { if (active) setImg(image); }).catch(() => toast.error("QR image could not be generated. Please reopen it."));
    return () => { active = false; };
  }, [open, url]);

  const file = `qr-${vehicle.stock_number ?? vehicle.public_token}.png`;
  const print = () => {
    if (!img) return;
    try {
      const html = quickStickerHtml({ image: img, title, stock: vehicle.stock_number, dealer: dealerName, price: vehicle.price, width: labelWidth, height: labelHeight, showPrice });
      const w = window.open("", "_blank", "width=480,height=640");
      if (!w) { toast.error("Allow the print window to open, then try again."); return; }
      w.opener = null;
      w.document.write(html); w.document.close();
      const image = w.document.querySelector("img");
      if (image?.complete) w.print(); else image?.addEventListener("load", () => w.print(), { once: true });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Sticker not ready"); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={size} variant="outline" onClick={(e) => e.stopPropagation()}><QrCode className="mr-1 size-4" />{label}</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Stock {vehicle.stock_number ?? "—"} · VIN {vehicle.vin ?? "—"}{dealerName ? ` · ${dealerName}` : ""} · Source: vehicle QR</DialogDescription>
        </DialogHeader>
        {state.kind === "ready" ? (
          <>
            <a href={state.url} target="_blank" rel="noopener noreferrer" className="mx-auto block rounded-md bg-background p-2">
              {img ? <img src={img} alt={`QR code for ${title}`} width={288} height={288} className="size-72" /> : <div className="size-72 animate-pulse bg-muted" />}
            </a>
            <p className="break-all text-center font-mono text-xs text-muted-foreground">{state.url}</p>
            <fieldset className="grid grid-cols-2 gap-3 border-t pt-3"><legend className="text-sm font-semibold">Sticker size</legend>
              <label className="text-xs">Width (mm)<Input aria-label="Sticker width (mm)" type="number" min={40} max={210} step={0.5} value={labelWidth} onChange={e => setLabelWidth(Number(e.target.value))} /></label>
              <label className="text-xs">Height (mm)<Input aria-label="Sticker height (mm)" type="number" min={60} max={297} step={0.5} value={labelHeight} onChange={e => setLabelHeight(Number(e.target.value))} /></label>
              <label className="col-span-2 flex gap-2 text-xs"><input type="checkbox" checked={showPrice} onChange={e => setShowPrice(e.target.checked)} disabled={vehicle.price == null} />Include saved price</label>
            </fieldset>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild size="sm" disabled={!img}><a href={img ?? undefined} download={file}><Download className="mr-1 size-4" />Download PNG</a></Button>
              <Button size="sm" variant="outline" onClick={print} disabled={!img}><Printer className="mr-1 size-4" />Print sticker</Button>
              <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(state.url).then(() => toast.success("Link copied"))}><Copy className="mr-1 size-4" />Copy link</Button>
            </div>
          </>
        ) : (
          <div role="alert" className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold"><Lock className="size-4" />QR codes are on hold, so none is shown</p>
            <p className="text-muted-foreground">An unscannable or wrong code on a sticker is worse than none. A printable code appears here once these items are fixed:</p>
            <ul className="list-disc space-y-1 pl-5">{state.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            {state.plannedUrl && <p className="text-xs text-muted-foreground">Permanent address this vehicle will use: <span className="break-all font-mono">{state.plannedUrl}</span></p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
