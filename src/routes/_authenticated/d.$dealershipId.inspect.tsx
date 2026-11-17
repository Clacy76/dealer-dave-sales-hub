import { createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { z } from 'zod';
import { useAuth } from '@/lib/auth';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { InspectCar } from '@/components/consumer/InspectCar';
import type { Inspection } from '@/lib/consumer/inspection';
import { dealerStore, type DealerInspection } from '@/lib/inspections/dealer-store';
import { AuctionDave } from '@/components/inspections/AuctionDave';
import { emptyAuction, maxBidWorksheet, type AuctionInfo, type DealerFields } from '@/lib/inspections/auction';

export const Route = createFileRoute('/_authenticated/d/$dealershipId/inspect')({
  validateSearch: z.object({ mode: z.enum(['inspect', 'auction']).optional(), vehicleId: z.string().uuid().optional(), tradeInId: z.string().uuid().optional() }),
  head: () => ({ meta: [{ title: 'Inspect Vehicle — DealerIQ' }, { name: 'description', content: 'Guided dealership vehicle inspection and auction evaluation.' }, { property: 'og:title', content: 'Inspect Vehicle — DealerIQ' }, { property: 'og:description', content: 'Dealership-private guided inspections.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: DealerInspect,
});

const F: [keyof AuctionInfo, string][] = [['source', 'Auction / source'], ['lot', 'Lot / run #'], ['conditionGrade', 'Condition grade'], ['sellerClaims', 'Seller claims'], ['disclosures', 'Announced disclosures'], ['targetRetail', 'Target retail $'], ['buyerFee', 'Buyer fee $'], ['otherFees', 'Other fees $'], ['transport', 'Transport $'], ['recon', 'Estimated recon $'], ['desiredGross', 'Desired gross $']];

function DealerInspect() {
  const { dealershipId } = Route.useParams(); const search = Route.useSearch(); const { user } = useAuth();
  const store = useMemo(() => dealerStore(dealershipId), [dealershipId]);
  const mode = search.mode ?? 'inspect';
  const newDraft = (): Inspection => ({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), vehicle: { vin: '', year: '', make: '', model: '', trim: '', mileage: '' }, photos: [], assessment: null, assessedAt: null,
    dealer: { mode, vehicleId: search.vehicleId ?? null, tradeInId: search.tradeInId ?? null, candidate: false, notes: '', auction: mode === 'auction' ? emptyAuction() : null } });
  return <main className="mx-auto max-w-4xl px-4 py-6">
    <h1 className="mb-1 font-display text-2xl font-bold">{mode === 'auction' ? 'Auction / Wholesale Evaluation' : 'Inspect Vehicle'}</h1>
    <p className="mb-5 text-sm text-muted-foreground">Saved privately for this dealership. Shopper inspections from Take D.A.I.V.E. never appear here.{search.vehicleId ? ' Linked to an inventory vehicle.' : search.tradeInId ? ' Linked to a trade-in.' : ''}</p>
    <InspectCar principal={user?.id ?? null} signedIn={!!user} cars={[]} audience="dealer" store={store as never} newDraft={newDraft} autoStart={!!(search.vehicleId || search.tradeInId || search.mode)}
      extra={(cur, set, save) => { const d = cur.dealer as DealerFields | undefined; if (!d) return null; const upd = (n: Partial<DealerFields>) => set({ ...cur, dealer: { ...d, ...n } }); const a = d.auction; const w = a ? maxBidWorksheet(a) : null;
        return <section className="space-y-3 rounded-md border border-border bg-card p-4"><h3 className="font-semibold">Dealership details</h3>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.candidate} onChange={e => upd({ candidate: e.target.checked })} onBlur={() => void save(cur)} />Mark as acquisition candidate (stays here; inventory changes only through imports)</label>
          <label className="block text-sm">Notes<Input value={d.notes} maxLength={4000} onChange={e => upd({ notes: e.target.value })} onBlur={() => void save(cur as DealerInspection)} /></label>
          {a && <><div className="grid gap-2 sm:grid-cols-2">{F.map(([k, l]) => <label key={k} className="block text-sm">{l}<Input value={a[k] as string} maxLength={500} onChange={e => upd({ auction: { ...a, [k]: e.target.value } })} onBlur={() => void save(cur)} /></label>)}</div>
            <div className="space-y-2"><p className="text-sm font-medium">Your comps (optional — used only when Target retail is blank)</p>
              {a.comps.map((c, i) => <div key={i} className="flex gap-2"><Input aria-label={`Comp ${i + 1} source`} placeholder="Source" value={c.source} maxLength={120} onChange={e => upd({ auction: { ...a, comps: a.comps.map((x, j) => j === i ? { ...x, source: e.target.value } : x) } })} onBlur={() => void save(cur)} /><Input aria-label={`Comp ${i + 1} price`} placeholder="Price $" inputMode="decimal" value={c.price} maxLength={20} onChange={e => upd({ auction: { ...a, comps: a.comps.map((x, j) => j === i ? { ...x, price: e.target.value } : x) } })} onBlur={() => void save(cur)} /><Button type="button" variant="ghost" size="sm" onClick={() => { const n = { ...cur, dealer: { ...d, auction: { ...a, comps: a.comps.filter((_, j) => j !== i) } } }; set(n); void save(n); }}>Remove</Button></div>)}
              {a.comps.length < 10 && <Button type="button" size="sm" variant="outline" onClick={() => upd({ auction: { ...a, comps: [...a.comps, { source: '', price: '', mileage: '', note: '' }] } })}>Add comp</Button>}
              <p className="text-xs text-muted-foreground">Comps you enter from your own market tool. DealerIQ fetches no market data.</p></div>
            <div className="rounded-md border border-border p-3 text-sm"><b>Max-bid worksheet</b>{w?.ok ? <><p>Retail basis ({w.retailFrom}) ${w.retailBasis.toLocaleString()}</p>{w.costs.map(c => <p key={c.label}>− {c.label} ${c.amount.toLocaleString()}</p>)}<p className="font-bold">= Max bid ${w.maxBid.toLocaleString()}</p><p className="text-xs text-muted-foreground">Arithmetic of your inputs only — not a valuation.</p></> : <p className="text-muted-foreground">Needs: {w && !w.ok ? w.missing.join(', ') : ''}. No number is shown until every input is entered.</p>}</div></>}
          <AuctionDave inspectionId={cur.id} saveFirst={() => save(cur)} />
        </section>; }} />
  </main>;
}
