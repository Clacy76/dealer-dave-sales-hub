import { useRef, useState } from 'react';
import { Car, ChevronLeft, ChevronRight } from 'lucide-react';

/** Approved-photo gallery for one vehicle. Only the photos passed in (server-approved, signed) are shown; no substitute imagery. */
export function VehicleGallery({ title, photos }: { title: string; photos: string[] }) {
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const list = photos.filter(p => !failed.has(p));
  const [idx, setIdx] = useState(0);
  const touch = useRef<number | null>(null);
  const i = list.length ? Math.min(idx, list.length - 1) : 0;
  const go = (d: number) => list.length > 1 && setIdx((i + d + list.length) % list.length);
  if (!list.length) return (
    <div data-testid="gallery-fallback" className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/60 text-muted-foreground">
      <Car className="size-12" aria-hidden /><p className="mt-2 text-sm font-semibold">Photos coming soon</p><p className="mt-1 px-6 text-center text-xs">Ask D.A.I.V.E. or the dealership team about this vehicle.</p>
    </div>);
  const cur = list[i]!;
  return (
    <div className="space-y-2">
      <div role="region" aria-roledescription="carousel" aria-label={`${title} photos`} tabIndex={0}
        onKeyDown={e => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}
        onTouchStart={e => { touch.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={e => { const s = touch.current, x = e.changedTouches[0]?.clientX; touch.current = null; if (s != null && x != null && Math.abs(x - s) > 40) go(x < s ? 1 : -1); }}
        className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <img key={cur} src={cur} alt={`${title} — photo ${i + 1} of ${list.length}`} className="size-full object-cover" onError={() => setFailed(f => new Set(f).add(cur))} />
        {list.length > 1 && <>
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/85 text-foreground shadow hover:bg-background"><ChevronLeft className="size-5" /></button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/85 text-foreground shadow hover:bg-background"><ChevronRight className="size-5" /></button>
          <span aria-live="polite" className="absolute bottom-2 right-2 rounded-full bg-background/85 px-2.5 py-1 text-xs font-semibold text-foreground">{i + 1} / {list.length}</span>
        </>}
      </div>
      {list.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Choose a photo">
        {list.map((p, n) => <button key={p} type="button" aria-label={`Show photo ${n + 1} of ${list.length}`} aria-current={n === i} onClick={() => setIdx(n)}
          className={`h-16 w-20 shrink-0 overflow-hidden rounded-md border-2 ${n === i ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100'}`}>
          <img src={p} alt="" className="size-full object-cover" onError={() => setFailed(f => new Set(f).add(p))} />
        </button>)}
      </div>}
    </div>);
}
