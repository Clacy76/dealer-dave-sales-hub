import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Car, MessageCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GarageButton, SaveToGarageButton } from '@/components/garage/Garage';
import { WebsiteLanguageToggle } from './WebsiteLanguageToggle';
import { websiteEmbedInventory } from '@/lib/dave/website-embed.functions';
import { BROWSE_COPY, ENTRY_COPY, useWebsiteChatLanguage } from '@/lib/dave/website-chat-i18n';
import { usePhotoRenewal } from '@/lib/dave/photo-renewal';

export type BrowseVehicle = { token: string; title: string; vin: string | null; stock: string | null; price: number | null; mileage: number | null; photo: string | null };
type Filters = { text: string; body: string; maxPrice: number | null; sort: 'recommended' | 'price_asc' | 'price_desc' };
const BODIES = ['SUV', 'Sedan', 'Truck', 'Minivan', 'Coupe', 'Convertible', 'Wagon'] as const;
const field = 'h-11 w-full rounded-md border border-input bg-background px-2 text-sm';

/**
 * A reviewed store's customer-visible inventory, open before any sign-in. Choosing a car only hands its public link code
 * to the page; chatting still goes through the store's own verification, and saving through My Garage's own email code.
 */
export function WebsiteBrowse({ slug, dealer, assistant, initialText = '', featuredToken = null, onTalk, onChat, onStore }: { slug: string; dealer: string; assistant: string; initialText?: string; featuredToken?: string | null; onTalk: (v: BrowseVehicle) => void; onChat: () => void; onStore?: (token: string) => void }) {
  const browse = useServerFn(websiteEmbedInventory);
  const [lang, setLang] = useWebsiteChatLanguage(true);
  const T = BROWSE_COPY[lang];
  const [filters, setFilters] = useState<Filters>({ text: initialText, body: '', maxPrice: null, sort: 'recommended' });
  const [items, setItems] = useState<BrowseVehicle[]>([]), [featured, setFeatured] = useState<BrowseVehicle | null>(null), [total, setTotal] = useState<number | null>(null), [live, setLive] = useState(false), [busy, setBusy] = useState(true), [error, setError] = useState(false);
  const latest = useRef(0), applied = useRef<Filters>(filters), broken = useRef(new Set<string>());
  async function load(f: Filters, offset: number) {
    const n = ++latest.current; applied.current = f; setBusy(true); setError(false);
    try {
      const r = await browse({ data: { slug, filters: f, offset, selected: featuredToken } });
      if (n !== latest.current) return;
      if (!r) { setError(true); return; }
      setItems(prev => offset ? [...prev, ...r.vehicles.filter(v => !prev.some(p => p.token === v.token))] : r.vehicles);
      setFeatured(r.featured); setTotal(r.total); setLive(r.liveVerified);
      const first = r.featured?.token ?? r.vehicles[0]?.token;
      if (first) onStore?.(first);
    } catch { if (n === latest.current) setError(true); }
    finally { if (n === latest.current) setBusy(false); }
  }
  useEffect(() => { void load(filters, 0); }, [slug, featuredToken]);
  /** Fresh links only for the pictures that failed (a window left open past the link's life); the list itself is untouched. */
  async function renewPhotos() {
    const n = latest.current, pages = Math.min(10, Math.ceil(items.length / 12));
    if (!pages || !broken.current.size) return;
    try {
      const read = await Promise.all(Array.from({ length: pages }, (_, i) => browse({ data: { slug, filters: applied.current, offset: i * 12, selected: featuredToken } })));
      if (n !== latest.current) return;
      const want = broken.current; broken.current = new Set();
      const fresh = new Map<string, string | null>();
      for (const r of read) { if (!r) continue; for (const v of r.vehicles) fresh.set(v.token, v.photo); if (r.featured) fresh.set(r.featured.token, r.featured.photo); }
      const swap = (v: BrowseVehicle) => { const p = want.has(v.token) ? fresh.get(v.token) : null; return p ? { ...v, photo: p } : v; };
      setItems(prev => prev.map(swap)); setFeatured(f => f ? swap(f) : f);
    } catch { /* the card keeps its no-photo note */ }
  }
  const askRenew = usePhotoRenewal(() => { void renewPhotos(); });
  const clear = () => { const f: Filters = { text: '', body: '', maxPrice: null, sort: 'recommended' }; setFilters(f); void load(f, 0); };
  const card = (v: BrowseVehicle, viewing = false) => <li key={v.token} className={`flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card text-card-foreground ${viewing ? 'border-2 border-primary' : 'border-border'}`}>
    <Photo key={`${v.token}:${v.photo ?? ''}`} vehicle={v} fallback={T.noPhoto} onFail={() => { broken.current.add(v.token); askRenew(v.token); }} />
    <div className="flex flex-1 flex-col gap-2 p-3">
      {viewing && <p className="text-xs font-semibold uppercase tracking-wide text-primary">{T.viewing}</p>}
      <h3 className="break-words font-display text-base font-bold leading-tight">{v.title}</h3>
      <p className="text-lg font-bold text-primary">{v.price === null ? <span className="text-sm font-medium text-muted-foreground">{T.noPrice}</span> : `$${v.price.toLocaleString('en-US')}`}</p>
      <p className="text-xs text-muted-foreground">{[v.mileage === null ? null : T.miles(v.mileage), v.stock ? `${T.stock} ${v.stock}` : null].filter(Boolean).join(' · ')}</p>
      <div className="mt-auto grid gap-2 pt-1">
        <Button type="button" className="h-auto min-h-11 whitespace-normal" aria-label={T.askAria(assistant, v.title)} onClick={() => onTalk(v)}><MessageCircle className="size-4 shrink-0" />{T.ask(assistant)}</Button>
        <SaveToGarageButton compact token={v.token} title={v.title} />
      </div>
    </div>
  </li>;
  const rest = featured ? items.filter(v => v.token !== featured.token) : items;
  return <main lang={lang} className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="min-w-0"><h1 className="break-words font-display text-2xl font-bold leading-tight sm:text-3xl">{T.title(dealer)}</h1><p className="mt-1 text-sm text-muted-foreground">{T.sub(assistant)}</p></div>
      <WebsiteLanguageToggle lang={lang} onChange={setLang} label={ENTRY_COPY[lang].languageLabel} />
    </header>
    <div className="mt-3 flex flex-wrap gap-2"><Button type="button" variant="outline" className="min-h-11" onClick={onChat}><MessageCircle className="size-4 shrink-0" />{T.chat(assistant)}<ArrowRight className="size-4 shrink-0" /></Button><GarageButton /></div>
    <form className="mt-4 space-y-2" role="search" aria-label={T.searchLabel} onSubmit={e => { e.preventDefault(); void load(filters, 0); }}>
      <div className="flex gap-2"><Input className="h-11 min-w-0 flex-1" aria-label={T.searchLabel} placeholder={T.searchHint} maxLength={200} value={filters.text} onChange={e => setFilters({ ...filters, text: e.target.value })} /><Button type="submit" className="min-h-11" disabled={busy}><Search className="size-4 shrink-0" />{T.search}</Button></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="text-xs font-medium">{T.body}<select className={field} value={filters.body} onChange={e => { const f = { ...filters, body: e.target.value }; setFilters(f); void load(f, 0); }}><option value="">{T.any}</option>{BODIES.map(b => <option key={b} value={b}>{T.bodies[b] ?? b}</option>)}</select></label>
        <label className="text-xs font-medium">{T.maxPrice}<Input className="h-11" type="number" inputMode="numeric" min={0} step={500} value={filters.maxPrice ?? ''} onChange={e => setFilters({ ...filters, maxPrice: e.target.value ? Math.max(0, Number(e.target.value)) : null })} /></label>
        <label className="text-xs font-medium">{T.sort}<select className={field} value={filters.sort} onChange={e => { const f = { ...filters, sort: e.target.value as Filters['sort'] }; setFilters(f); void load(f, 0); }}><option value="recommended">{T.recommended}</option><option value="price_asc">{T.low}</option><option value="price_desc">{T.high}</option></select></label>
        <Button type="button" variant="ghost" className="min-h-11 self-end" disabled={busy} onClick={clear}>{T.clear}</Button>
      </div>
    </form>
    <p className="mt-3 text-xs text-muted-foreground">{total !== null && <span className="font-semibold text-foreground">{T.count(total)} · </span>}{live ? T.live : T.saved}</p>
    {error && <div role="alert" className="mt-3 space-y-2 text-sm"><p className="text-destructive">{T.error}</p><Button type="button" variant="outline" className="min-h-11" onClick={() => void load(filters, 0)}>{T.retry}</Button></div>}
    {busy && !items.length && <p role="status" className="mt-3 text-sm text-muted-foreground">{T.loading}</p>}
    {!busy && !error && total === 0 && <p role="status" className="mt-3 text-sm">{T.none}</p>}
    <ul aria-label={T.results} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{featured && card(featured, true)}{rest.map(v => card(v))}</ul>
    {total !== null && items.length < total && items.length > 0 && <Button type="button" variant="outline" className="mt-4 min-h-11 w-full" disabled={busy} onClick={() => void load(filters, items.length)}>{busy ? T.loading : T.more}</Button>}
    <p className="mt-5 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">{T.gate(assistant, dealer)}</p>
  </main>;
}

/** Only the approved photo the server returned for this car; a failed image shows the fallback, never another car. */
function Photo({ vehicle, fallback, onFail }: { vehicle: BrowseVehicle; fallback: string; onFail: () => void }) {
  const [failed, setFailed] = useState(false);
  return <div className="flex aspect-[16/10] items-center justify-center overflow-hidden bg-muted">
    {vehicle.photo && !failed ? <img src={vehicle.photo} alt={vehicle.title} loading="lazy" className="h-full w-full object-cover" onError={() => { setFailed(true); onFail(); }} />
      : <div className="text-center text-xs text-muted-foreground"><Car className="mx-auto mb-1 size-7" aria-hidden />{fallback}</div>}
  </div>;
}
