import { ArrowLeft, ArrowRight, Footprints, X, Car } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { VehicleGallery } from './VehicleGallery';
import { listedMoney } from '@/lib/dave/vehicle-guidance';
import { WALKAROUND_STOPS, walkaroundCommand, type WalkaroundState } from '@/lib/dave/walkaround';

export function WalkaroundPanel({state,lang,title,photos,price,disabled,onCommand}:{state:WalkaroundState;lang:'en'|'es';title:string;photos:string[];price:number|null;disabled:boolean;onCommand:(q:string)=>void}) {
  const es=lang==='es';
  return <section className="space-y-3 border-t border-border pt-4" aria-label={es?'Recorrido guiado':'Guided walkaround'}>
    <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><Footprints className="size-4"/>{es?'Recorrido guiado':'Guided walkaround'}</h3><Button type="button" variant="ghost" size="icon" title={es?'Terminar recorrido':'End walkaround'} aria-label={es?'Terminar recorrido':'End walkaround'} disabled={disabled} onClick={()=>onCommand(es?'Terminar el recorrido':'End walkaround')}><X className="size-4"/></Button></div>
    <p className="break-words text-sm font-semibold">{title}{price==null?'':` · ${listedMoney(price)}`}</p>
    <div className="flex items-center gap-2"><Button type="button" variant="outline" size="icon" title={es?'Parada anterior':'Previous stop'} aria-label={es?'Parada anterior':'Previous stop'} disabled={disabled||state.step===0} onClick={()=>onCommand(walkaroundCommand(Math.max(0,state.step-1),lang))}><ArrowLeft className="size-4"/></Button>
      <select aria-label={es?'Parada del recorrido':'Walkaround stop'} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm text-foreground" value={state.step} disabled={disabled} onChange={e=>onCommand(walkaroundCommand(Number(e.target.value),lang))}>{WALKAROUND_STOPS.map((s,i)=><option key={i} value={i}>{i===0?'':`${i}/7 · `}{s[lang]}</option>)}</select>
      <Button type="button" variant="default" size="icon" title={es?'Siguiente parada':'Next stop'} aria-label={es?'Siguiente parada':'Next stop'} disabled={disabled||state.step===7||state.paused} onClick={()=>onCommand(es?'Siguiente':'Next')}><ArrowRight className="size-4"/></Button></div>
    {state.step>0&&!state.paused&&(photos.length?<><VehicleGallery key={title} title={title} photos={photos}/><p className="text-xs text-muted-foreground">{es?'Fotos aprobadas del anuncio; las vistas disponibles pueden no cubrir cada parte. No son un informe de condición.':'Approved listing photos; available views may not cover every area. Not a condition report.'}</p></>:<div className="flex items-center gap-2 border-l-2 border-border pl-3 text-sm text-muted-foreground"><Car className="size-4 shrink-0"/>{es?'No hay fotos aprobadas disponibles para esta unidad.':'No approved photos available for this unit.'}</div>)}
  </section>;
}