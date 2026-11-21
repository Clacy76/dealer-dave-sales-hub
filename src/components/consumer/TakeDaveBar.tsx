import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import QRCode from "qrcode";
import { Download, ExternalLink, Share, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { detectPlatform, knownInstalled, saveRecentVisit, type Platform } from "@/lib/consumer/handoff";
import { BrandIcon } from "@/components/BrandLogo";
import { qrEntryPath } from '@/lib/consumer/qr-entry';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Sticky bottom CTA on the customer QR page. Real install prompt where the browser offers one, honest steps elsewhere; no app-store links until native apps are published. */
export function TakeDaveBar({ token, dealer, vehicle, kind='vehicle', selected, source, compact=false }: { token: string; dealer: string; vehicle: string; kind?: 'vehicle'|'sign'; selected?: string; source?: 'website'|'qr'; compact?: boolean }) {
  const entryPath = qrEntryPath({kind,token,...(selected?{selected}:{}),...(source?{source}:{})});
  const [platform, setPlatform] = useState<Platform | null>(null), [evt, setEvt] = useState<PromptEvent | null>(null);
  const [installed, setInstalled] = useState(false), [open, setOpen] = useState(false), [keyboard, setKeyboard] = useState(false), [qr, setQr] = useState("");
  useEffect(() => {
    saveRecentVisit({ token, dealer, vehicle, kind, ...(selected?{selected}:{}),...(source?{source}:{}) });
    setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints));
    setInstalled(knownInstalled());
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as PromptEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt); window.addEventListener("appinstalled", onInstalled);
    const vv = window.visualViewport;
    const onResize = () => setKeyboard(!!vv && window.innerHeight - vv.height > 150);
    vv?.addEventListener("resize", onResize);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); vv?.removeEventListener("resize", onResize); };
  }, [token, dealer, vehicle, kind, selected, source]);
  useEffect(() => {
    setQr('');
    let active=true;
    if (open && platform === "desktop") QRCode.toDataURL(`${window.location.origin}${entryPath}`, { margin: 4, width: 220, errorCorrectionLevel: "M" }).then(value=>{if(active)setQr(value);}).catch(() => {if(active)setQr('');});
    return()=>{active=false;};
  }, [open, platform, entryPath]);
  if (!platform || keyboard) return null;

  async function primary() {
    if (installed) { window.open("/take-dave", "_blank", "noopener"); return; }
    if (evt) { await evt.prompt(); const c = await evt.userChoice; if (c.outcome === "accepted") setInstalled(true); setEvt(null); return; }
    setOpen(true);
  }
  const label = installed ? "Open D.A.I.V.E." : platform === "desktop" ? "Continue on your phone" : "Take D.A.I.V.E. With You";
  return <>
    {!compact && <div aria-hidden className="h-24" />}
    <div className={compact ? 'mt-5 border-t border-border pt-4' : 'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-3 pt-3 shadow-2xl backdrop-blur'} style={compact ? undefined : { paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <div className="mx-auto flex max-w-5xl items-center gap-3">
        <BrandIcon className="size-10 shrink-0" />
        <div className="min-w-0 flex-1"><p className={`${compact ? 'text-wrap' : 'truncate'} font-display text-sm font-bold`}>{compact ? 'Take D.A.I.V.E. With You' : label}</p><p className="text-xs text-muted-foreground">{compact ? 'Save to your phone' : 'Private shortlist, inspections and D.A.I.V.E. — free'}</p></div>
        <Button type="button" onClick={primary} variant={compact ? 'outline' : 'default'} className="shrink-0">{installed ? <ExternalLink /> : platform === "desktop" ? <Smartphone /> : <Download />}{installed ? "Open" : platform === "desktop" ? "Show QR" : "Install"}</Button>
      </div>
    </div>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
        <SheetHeader><SheetTitle>Take D.A.I.V.E. With You</SheetTitle><SheetDescription>Your chat here stays open. Nothing new is shared with {dealer}.</SheetDescription></SheetHeader>
        <div className="space-y-4 px-4 text-sm">
          {platform === "ios" && <ol className="list-decimal space-y-2 pl-5"><li>Tap <strong>Open D.A.I.V.E.</strong> below (opens in a new Safari tab).</li><li>Tap <Share className="inline size-4" aria-label="Share" /> <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li><li>Come back to this tab any time to keep chatting.</li></ol>}
          {platform === "android" && <ol className="list-decimal space-y-2 pl-5"><li>Tap <strong>Open D.A.I.V.E.</strong> below.</li><li>Tap <strong>Install</strong> when Chrome offers it, or ⋮ menu → <strong>Install app</strong>.</li></ol>}
          {platform === "desktop" && <div className="flex flex-col items-center gap-2">{qr ? <img src={qr} alt="QR code to open this vehicle on your phone" className="size-48 rounded-md bg-card" /> : <p className="text-muted-foreground">Preparing code…</p>}<p className="text-center text-muted-foreground">Scan with your phone camera to open this car there. The code carries only the car's public link — no chat or account details.</p></div>}
          {platform !== "desktop" && <Button asChild className="w-full"><a href="/take-dave" target="_blank" rel="noopener">Open D.A.I.V.E.<ExternalLink /></a></Button>}
          <p className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">This dealership link stays under “Recent dealership visits”. iPhone keeps installed-app storage separate: open <Link to="/my-chats" className="underline">My Chats</Link> there and verify the same email. Older anonymous chats are not attached automatically. Your personal shortlist and inspections are never sent to the dealership automatically.</p>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setOpen(false)}><X />Back to chat</Button>
        </div>
      </SheetContent>
    </Sheet>
  </>;
}
