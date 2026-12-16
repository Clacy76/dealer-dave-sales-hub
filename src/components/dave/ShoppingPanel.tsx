import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { RefreshCw, Calculator, ArrowRight, GitCompareArrows, Check, Loader2 } from 'lucide-react';
import { ShoppingVehiclePhoto } from './ShoppingVehiclePhoto';
import { SaveToGarageButton } from '@/components/garage/Garage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { shoppingSearch } from '@/lib/dave/shopping.functions';
import { usePhotoRenewal } from '@/lib/dave/photo-renewal';
import { ratesForBand, type PublicRateOption } from '@/lib/deals/negotiation';
import { emptyShoppingFilters, paymentScenario, maxScenarioPrice, PAYMENT_DISCLOSURE, type PaymentAssumptions, type ShoppingEntry, type ShoppingVehicle, type ShoppingFilters } from '@/lib/dave/shopping';

export function ShoppingPanel({ entry, activeToken, pendingToken, onSelect, onActive, renewFor, disabled = false }: { entry: ShoppingEntry; activeToken?: string | null; pendingToken?: string | null; onSelect: (v: ShoppingVehicle) => void; onActive?: (v: ShoppingVehicle) => void; /** A car whose picture failed outside this panel (the pinned car) and needs a fresh link. */ renewFor?: { token: string; at: number } | null; disabled?: boolean }) {
  const search = useServerFn(shoppingSearch);
  const [filters,setFilters] = useState<ShoppingFilters>({...emptyShoppingFilters});
  const [result,setResult] = useState<Awaited<ReturnType<typeof shoppingSearch>> | null>(null);
  const [busy,setBusy] = useState(false),[error,setError] = useState(''),[compare,setCompare] = useState<string[]>([]);
  const applied = useRef<ShoppingFilters>(filters), broken = useRef(new Set<string>());
  async function refresh(f=filters) {
    applied.current=f;setBusy(true);setError('');
    try {setResult(await search({data:{entry,filters:f,selected:activeToken}}));}
    catch(e){setError(e instanceof Error?e.message:'Inventory unavailable');}
    finally{setBusy(false);}
  }
  useEffect(()=>{void refresh();},[entry.kind,entry.access,activeToken]);
  /** Fresh links only for the pictures that failed; every other card keeps the picture it already shows. */
  async function renewPhotos() {
    if(!broken.current.size)return;
    try {
      const r=await search({data:{entry,filters:applied.current,selected:activeToken}});
      const want=broken.current;broken.current=new Set();
      const fresh=new Map<string,string|null>();
      for(const v of r.vehicles)fresh.set(v.token,v.photo);
      if(r.active)fresh.set(r.active.token,r.active.photo);
      const swap=<T extends {token:string;photo:string|null}>(v:T):T=>{const p=want.has(v.token)?fresh.get(v.token):null;return p?{...v,photo:p}:v;};
      setResult(cur=>cur?{...cur,vehicles:cur.vehicles.map(swap),active:cur.active?swap(cur.active):cur.active}:cur);
    } catch { /* the card keeps its "Photo unavailable" note */ }
  }
  const askRenew = usePhotoRenewal(()=>{void renewPhotos();});
  const failed = (token:string)=>{broken.current.add(token);askRenew(token);};
  useEffect(()=>{if(renewFor)failed(renewFor.token);},[renewFor?.token,renewFor?.at]);
  const active = result?.active;
  useEffect(()=>{if(active)onActive?.(active);},[active?.token,active?.photo]);
  const comparison = result?.vehicles.filter(v=>compare.includes(v.token)) ?? [];
  return <section className="min-w-0 space-y-3 border-t pt-4" aria-label="Shop with D.A.V.E.">
    <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Browse inventory</h3><Button variant="ghost" size="icon" aria-label="Refresh dealer inventory" disabled={busy} onClick={()=>refresh()}><RefreshCw className="size-4"/></Button></div>
    
    <form className="space-y-2" onSubmit={e=>{e.preventDefault();void refresh();}}><div className="flex gap-2"><Input className="min-w-0 flex-1" aria-label="Shopping keywords" placeholder="Search — e.g. SUV under $20k, Lexus, third row" value={filters.text} maxLength={200} onChange={e=>setFilters({...filters,text:e.target.value})}/><Button type="submit" disabled={busy}>Search</Button></div><details className="rounded-md border border-border px-3 py-2"><summary className="cursor-pointer text-sm font-semibold">Filters</summary><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      <label className="text-xs">Minimum seats<Input aria-label="Minimum seats" type="number" min={1} max={50} value={filters.minSeats??''} onChange={e=>setFilters({...filters,minSeats:e.target.value?Number(e.target.value):null})}/></label>
      <label className="text-xs">Body style<select aria-label="Shopping body style" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={filters.body} onChange={e=>setFilters({...filters,body:e.target.value})}><option value="">Any</option>{['SUV','Sedan','Truck','Minivan','Coupe','Convertible','Wagon'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label className="text-xs">Maximum price<Input aria-label="Shopping maximum price" type="number" min={0} value={filters.maxPrice??''} onChange={e=>setFilters({...filters,maxPrice:e.target.value?Number(e.target.value):null})}/></label>
      <label className="text-xs">Maximum mileage<Input aria-label="Shopping maximum mileage" type="number" min={0} value={filters.maxMileage??''} onChange={e=>setFilters({...filters,maxMileage:e.target.value?Number(e.target.value):null})}/></label>
      <label className="text-xs">Sort<select aria-label="Shopping sort" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={filters.sort ?? 'recommended'} onChange={e=>setFilters({...filters,sort:e.target.value as ShoppingFilters['sort']})}><option value="recommended">Recommended</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label>
      <Button type="button" variant="outline" size="sm" className="self-end" disabled={busy} onClick={()=>{setFilters({...emptyShoppingFilters});void refresh({...emptyShoppingFilters});}}>Clear filters</Button></div></details></form>
    <p className="text-xs text-muted-foreground">{result?.liveVerified?'Recent feed and availability verified.':'Saved available inventory — live feed not verified; confirm availability before visiting.'} {result?.feedSuccess?`Last feed: ${new Date(result.feedSuccess).toLocaleString()}.`:''} {result&&!result.complete?'Partial inventory results.':''}</p>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {busy&&<p role="status" className="text-sm text-muted-foreground">Checking this dealership…</p>}
    {result&&!busy&&<p className="text-xs">{result.total} matches{filters.minSeats?' with verified seating':''}</p>}
    <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
      {result?.vehicles.map(v=><article key={v.token} aria-current={activeToken===v.token?'true':undefined} className={`w-64 shrink-0 snap-start overflow-hidden rounded-md border bg-card ${activeToken===v.token?'border-primary ring-2 ring-primary':'border-border'}`}>
        <ShoppingVehiclePhoto vehicle={v} onFail={()=>failed(v.token)}/>
        <div className="space-y-2 p-3"><h4 className="min-h-10 text-sm font-semibold">{v.title}</h4><p className="text-sm">{v.price===null?'Price not published':`Listed $${v.price.toLocaleString()}`}</p><p className="text-xs text-muted-foreground">{v.seats===null?'Seats unverified':`${v.seats} seats`} · {v.mileage===null?'Mileage unavailable':`${v.mileage.toLocaleString()} mi`}</p><p className="text-xs">Stock: {v.stock??'Not provided'}</p><Button size="sm" variant={activeToken===v.token?'outline':'default'} aria-pressed={activeToken===v.token} className={`w-full font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-70 ${activeToken===v.token?'border-2 border-primary bg-background text-foreground hover:bg-muted':''}`} disabled={disabled&&activeToken!==v.token} onClick={()=>onSelect(v)}>{pendingToken===v.token?<><Loader2 className="size-4 animate-spin"/>Opening…</>:activeToken===v.token?<><Check className="size-4"/>Talking about this one</>:<><ArrowRight className="size-4"/>Talk about this one</>}</Button><Button size="sm" variant="ghost" className="w-full" aria-pressed={compare.includes(v.token)} onClick={()=>setCompare(c=>c.includes(v.token)?c.filter(t=>t!==v.token):[...c.slice(-1),v.token])}><GitCompareArrows className="size-4"/>{compare.includes(v.token)?'Remove comparison':'Compare'}</Button><SaveToGarageButton compact className="w-full" token={v.token} title={v.title}/></div>
      </article>)}
    </div>
    {comparison.length>0&&<div className="overflow-x-auto"><table className="w-full text-left text-xs"><caption className="text-left font-semibold">Quick compare</caption><thead><tr><th className="p-2">Vehicle</th><th className="p-2">Price</th><th className="p-2">Seats</th><th className="p-2">Miles</th></tr></thead><tbody>{comparison.map(v=><tr key={v.token} className="border-t"><td className="p-2">{v.title}</td><td className="p-2">{v.price?.toLocaleString()??'Not published'}</td><td className="p-2">{v.seats??'Unverified'}</td><td className="p-2">{v.mileage?.toLocaleString()??'Unknown'}</td></tr>)}</tbody></table></div>}
    <PaymentExplorer rates={result?.rates??[]} price={active?.price??null} onBudget={cap=>{const f={...filters,maxPrice:cap};setFilters(f);void refresh(f);}}/>
  </section>;
}

function PaymentExplorer({price,onBudget,rates}:{price:number|null;onBudget:(price:number)=>void;rates:PublicRateOption[]}) {
  const [i,setI]=useState<Omit<PaymentAssumptions,'price'>>({down:0,tradeEquity:null,tax:null,fees:null,apr:0,term:60,target:null});
  const [aprChosen,setAprChosen]=useState(false),[band,setBand]=useState(''),[scenario,setScenario]=useState('custom');
  let calculated:ReturnType<typeof paymentScenario>|null=null,cap:number|null=null,error='';
  try{if(aprChosen){if(price!==null)calculated=paymentScenario({...i,price});cap=maxScenarioPrice(i);}}catch(e){error=e instanceof Error?e.message:'Invalid assumptions';}
  const fields=[['target','Desired monthly payment'],['down','Down payment'],['tradeEquity','Estimated trade equity (optional)'],['tax','Known taxes (dollars)'],['fees','Known fees (dollars)']] as const;
  return <details className="border-t pt-3"><summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><Calculator className="size-4"/>Explore a payment scenario</summary><div className="mt-3 space-y-3">
    <p className="text-xs font-semibold">With approved credit. This is not final approval. Subject to lender approval.</p>
    <div className="grid grid-cols-2 gap-3">{fields.map(([key,label])=><label key={key} className="text-xs">{label}<Input aria-label={label} type="number" min={key==='tradeEquity'?undefined:0} step="0.01" value={i[key]??''} onChange={e=>setI({...i,[key]:e.target.value?Number(e.target.value):key==='down'?0:null})}/></label>)}
      <label className="text-xs">Preferred term (months)<Input aria-label="Preferred term" type="number" min={1} max={96} value={i.term} onChange={e=>setI({...i,term:Number(e.target.value)})}/></label>
      <label className="text-xs">Optional self-reported credit band<select aria-label="Optional credit band" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={band} onChange={e=>setBand(e.target.value)}><option value="">Prefer not to say</option><option>Below 600</option><option>600–659</option><option>660–719</option><option>720+</option><option>Not sure</option></select></label>
      <label className="col-span-2 text-xs">Illustrative APR scenario<select aria-label="Illustrative APR scenario" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={scenario} onChange={e=>{const v=e.target.value;setScenario(v);const dealer=rates.find(r=>'rate:'+r.id===v);if(dealer){const term=Math.min(dealer.termMax??i.term,Math.max(dealer.termMin??i.term,i.term));setI({...i,apr:dealer.apr,term});setAprChosen(true);}else if(v!=='custom'){setI({...i,apr:Number(v)});setAprChosen(true);}else setAprChosen(false);}}><option value="custom">Enter your assumption</option>{ratesForBand(rates,band).map(r=><option key={r.id} value={'rate:'+r.id}>Dealer special: {r.apr}% APR{r.termMin||r.termMax?` · ${r.termMin??''}–${r.termMax??''} mo`:''}{r.minScore?` · ${r.minScore}+ self-reported`:''} · with approved credit</option>)}<option value="8">8% illustration</option><option value="15">15% illustration</option><option value="22">22% higher-APR illustration</option></select></label>
      <label className="text-xs">Assumed APR (%)<Input aria-label="Assumed APR" type="number" min={0} max={36} step="0.1" value={aprChosen?i.apr:''} onChange={e=>{setAprChosen(e.target.value!=='');setScenario('custom');setI({...i,apr:Number(e.target.value)});}}/></label>
    </div>
    <p className="text-xs text-muted-foreground">Credit band stays on this screen, is not saved or sent, and never assigns a rate or rejects a vehicle. A 580 score alone cannot determine approval or affordability. Generic APR examples are editable assumptions, not lender rates; dealer specials are the store's posted programs, with approved credit and subject to lender approval. Negative trade equity increases financing.</p>
    {error&&<p role="alert" className="text-xs text-destructive">{error}</p>}
    {calculated&&<div role="status" className="border-l-2 border-primary pl-3 text-sm"><p className="font-semibold">Illustrative ${calculated.payment.toLocaleString(undefined,{minimumFractionDigits:2})}/month</p><p>Amount financed: ${calculated.financed.toLocaleString()} · {i.apr}% APR · {i.term} months · ${i.down.toLocaleString()} down</p><p className="text-xs">{calculated.complete?'Entered taxes and fees included.':'Incomplete estimate: unknown taxes/fees excluded.'} {calculated.withinTarget===false?'Above your target under these assumptions; we can explore alternatives.':''}</p></div>}
    {price===null&&<p className="text-xs text-muted-foreground">This vehicle has no published price; no vehicle payment can be calculated.</p>}
    {cap!==null&&<Button variant="outline" size="sm" onClick={()=>onBudget(cap)}>Explore listed prices up to ${cap.toLocaleString()}</Button>}
    <p className="text-xs text-muted-foreground">{PAYMENT_DISCLOSURE}</p>
  </div></details>;
}