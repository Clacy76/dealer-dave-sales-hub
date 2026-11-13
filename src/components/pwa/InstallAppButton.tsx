import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Shows the real browser install prompt when offered (Chrome/Edge/Android); otherwise accurate per-platform steps. */
export function InstallAppButton({ label }: { label: string }) {
  const [evt, setEvt] = useState<PromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [hint, setHint] = useState("");
  useEffect(() => {
    const ua = navigator.userAgent;
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    setHint(/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
      ? "On iPhone or iPad: open in Safari, tap Share, then Add to Home Screen."
      : /Android/i.test(ua) ? "On Android: open in Chrome, tap the ⋮ menu, then Install app or Add to Home screen."
      : "Use your browser menu to install, or open this page on your phone.");
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as PromptEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  if (installed) return <p className="text-sm text-muted-foreground">Installed — you're using the app.</p>;
  return (
    <div className="space-y-2">
      {evt && <Button type="button" onClick={async () => { await evt.prompt(); const c = await evt.userChoice; if (c.outcome === "accepted") setInstalled(true); setEvt(null); }}><Download />{label}</Button>}
      <p className="text-sm text-muted-foreground">{evt ? "Or: " : ""}{hint}</p>
    </div>
  );
}
