import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { WantedVehicle } from '@/lib/dave/acquisition';
export function WantedVehiclesEditor({value,onChange}:{value:WantedVehicle[];onChange:(v:WantedVehicle[])=>void}){
 const update=(i:number,p:Partial<WantedVehicle>)=>onChange(value.map((v,n)=>n===i?{...v,...p}:v));
 return <section aria-label="Wanted acquisition vehicles" className="space-y-3 border-t pt-4">
  <h3 className="font-semibold">Wanted acquisition vehicles</h3>
  {value.map((v,i)=><fieldset key={v.id} className="grid gap-3 border-b pb-4 sm:grid-cols-2 lg:grid-cols-3"><legend className="mb-2 text-sm font-medium">Wanted vehicle {i+1}</legend>
   <label className="text-xs">Make<Input aria-label={`Wanted make ${i+1}`} value={v.make} maxLength={60} onChange={e=>update(i,{make:e.target.value})}/></label>
   <label className="text-xs">Model (optional)<Input aria-label={`Wanted model ${i+1}`} value={v.model} maxLength={60} onChange={e=>update(i,{model:e.target.value})}/></label>
   <label className="text-xs">Minimum year<Input type="number" min={1900} max={2100} value={v.minYear} onChange={e=>update(i,{minYear:Number(e.target.value)})}/></label>
   <label className="text-xs">Maximum year<Input type="number" min={1900} max={2100} value={v.maxYear} onChange={e=>update(i,{maxYear:Number(e.target.value)})}/></label>
   <label className="text-xs">Maximum mileage (optional)<Input type="number" min={0} max={2000000} value={v.maxMileage??''} onChange={e=>update(i,{maxMileage:e.target.value?Number(e.target.value):null})}/></label>
   <label className="text-xs">Reason<Input aria-label={`Wanted reason ${i+1}`} value={v.reason} maxLength={200} onChange={e=>update(i,{reason:e.target.value})}/></label>
   <div className="flex items-center gap-3"><Switch aria-label={`Wanted vehicle ${i+1} active`} checked={v.active} onCheckedChange={active=>update(i,{active})}/><span className="text-sm">Active</span><Button variant="ghost" size="icon" aria-label={`Remove wanted vehicle ${i+1}`} onClick={()=>onChange(value.filter((_,n)=>n!==i))}><Trash2 className="size-4"/></Button></div>
  </fieldset>)}
  <Button variant="outline" size="sm" disabled={value.length>=30} onClick={()=>onChange([...value,{id:crypto.randomUUID(),make:'',model:'',minYear:2020,maxYear:2026,maxMileage:null,active:true,reason:''}])}><Plus className="size-4"/>Add wanted vehicle</Button>
 </section>;
}