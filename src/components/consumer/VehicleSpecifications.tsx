import type { Specifications, SourcedFact } from '@/lib/vehicles/specifications';
function FactList({facts}:{facts:SourcedFact[]}) {return <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">{facts.map((f,i)=><div key={`${f.field}-${i}`} className="min-w-0 border-b border-border pb-2"><dt className="text-xs text-muted-foreground">{f.field}</dt><dd className="break-words text-sm font-semibold">{f.value} {f.unit}</dd>{f.scope==='model_configuration'&&<p className="mt-1 text-xs text-muted-foreground">{f.configuration} · {f.match==='needs_confirmation'?'Needs configuration confirmation':'Configuration reference — not VIN build proof'}</p>}</div>)}</dl>;}
/** Receives only decoded public specifications, never dealer inventory/photos or privileged lookup. */
export function VehicleSpecifications({report}:{report:Specifications|undefined}) {
 if(!report)return null;
 const sources=[...new Map(report.oem.map(f=>[f.url,f])).values()];
 return <section aria-label="Vehicle specifications" className="min-w-0 space-y-4 border-t border-border pt-4">
 <div><h3 className="font-semibold">Manufacturer-reported VIN specifications</h3><p className="mt-1 text-xs text-muted-foreground">NHTSA vPIC · not an OEM build sheet</p>{report.vpic.length?<FactList facts={report.vpic}/>:<p className="mt-2 text-sm text-muted-foreground">No structured specifications were reported.</p>}</div>
 <div><h3 className="font-semibold">Official OEM configuration references</h3>{report.oem.length?<><FactList facts={report.oem}/><ul className="mt-3 space-y-1 text-xs">{sources.map(f=><li key={f.url}><a className="break-words text-primary underline" href={f.url} target="_blank" rel="noopener noreferrer">{f.source}</a> · Reviewed {f.reviewed}</li>)}</ul></>:<p className="mt-2 text-sm text-muted-foreground">No reviewed OEM coverage for this configuration.</p>}</div>
 <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Sources and items to confirm</summary><a className="mt-2 block break-words text-primary underline" href={report.vpic[0]?.url} target="_blank" rel="noopener noreferrer">NHTSA vPIC decode</a><ul className="mt-2 list-disc space-y-1 pl-4">{report.notices.map(n=><li key={n}>{n}</li>)}</ul></details>
 </section>;
}
