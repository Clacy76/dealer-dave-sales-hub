import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Car, ImageOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signedPhotoUrls } from "@/lib/inventory/queries";
import { photoRecovery } from "@/lib/inventory/spotlight-photo";

/** Key by dealer/vehicle/path in the parent so a selection never inherits image state. */
export function SpotlightPhoto({ path, title, testInventory, loading = false }: { path: string | null; title: string; testInventory: boolean; loading?: boolean }) {
  const [attempts, setAttempts] = useState(0);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const signed = useQuery({
    queryKey: ["spotlight-photo-url", path, attempts], enabled: !!path && !testInventory,
    queryFn: async () => { if (!path) return null; const urls = await signedPhotoUrls([path]); return urls[path] ?? null; },
    staleTime: 20 * 60000, refetchInterval: 25 * 60000, retry: false,
  });
  const url = !failed ? signed.data : null;
  const busy = loading || (!!path && !testInventory && (signed.isFetching || (!!url && loadedUrl !== url)));
  const missing = !url || failed;
  return <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-foreground">
    {url && <img key={`${url}/${attempts}`} src={url} alt={title} width={1600} height={900} className="absolute inset-0 size-full object-contain" onLoad={() => setLoadedUrl(url)} onError={() => {
      if (photoRecovery(attempts) === "refresh") { setLoadedUrl(null); setAttempts(1); } else setFailed(true);
    }} />}
    {(missing || busy) && <div className="relative flex size-full flex-col items-center justify-center gap-3 bg-muted px-5 py-8 text-center">
      {busy ? <RefreshCw className="size-9 motion-safe:animate-spin text-primary" /> : <Car className="size-14 text-primary" strokeWidth={1.2} />}
      <p className="text-base font-semibold" role={busy ? "status" : undefined}>{busy ? "Loading vehicle photo…" : "Photo unavailable"}</p>
      {!busy && <><p className="max-w-sm text-sm text-muted-foreground">{testInventory ? "TEST inventory · no verified vehicle photograph" : "No verified photograph is available for this exact vehicle."}</p><p className="max-w-sm text-xs text-muted-foreground">{title}</p></>}
      {!busy && path && !testInventory && <Button size="sm" variant="outline" onClick={() => { setFailed(false); setLoadedUrl(null); void signed.refetch(); }}><ImageOff className="size-4" />Retry photo</Button>}
    </div>}
  </div>;
}