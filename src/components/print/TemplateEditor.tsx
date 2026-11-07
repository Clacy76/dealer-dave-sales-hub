import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';import {Input} from '@/components/ui/input';
import {supabase} from '@/integrations/supabase/client';
import {preset,validateTemplate,type Template} from '@/lib/print/model';
import {renderLabel} from '@/lib/print/render';
import {DesignStudio} from './DesignStudio';
import {toast} from 'sonner';
import {useQuery} from '@tanstack/react-query';
export function TemplateEditor({value,onChange,dealer,canEdit}:{value:Template;onChange:(t:Template)=>void;dealer:string;canEdit:boolean}){
 const {data:photos=[]}=useQuery({queryKey:['approved-print-photos',dealer],queryFn:async()=>{const {data,error}=await supabase.from('vehicle_photos').select('id,storage_path,vehicle_id,caption').eq('dealership_id',dealer).eq('approved',true);if(error)throw error;return data;}});
 async function selectPhoto(id:string){const photo=photos.find(p=>p.id===id);if(!photo){update('photo',undefined);return;}const {data,error}=await supabase.storage.from('vehicle-photos').download(photo.storage_path);if(error){toast.error(error.message);return;}const reader=new FileReader();reader.onload=()=>{if(typeof reader.result==='string')update('photo',reader.result);};reader.readAsDataURL(data);}
 const [preview,setPreview]=useState('');const [error,setError]=useState('');const canvasRef=useRef<HTMLImageElement>(null);
 useEffect(()=>{let active=true;renderLabel(value,{id:'synthetic',title:'2026 Toyota Camry · Edición Especial',price:32900,stock_number:'TEST-001',mileage:2500,destination:'https://synthetic.invalid/TEST/vehicle'},true).then(c=>{if(active){setPreview(c.toDataURL());setError('');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[value]);
 const update=(key:keyof Template,v:unknown)=>onChange({...value,[key]:v});
 async function logo(file:File|undefined){if(!file)return;if(!['image/png','image/jpeg'].includes(file.type)||file.size>2*1024*1024){toast.error('Use a PNG or JPEG under 2 MB');return;}const path=`${dealer}/${crypto.randomUUID()}.${file.type==='image/png'?'png':'jpg'}`;const {error}=await supabase.storage.from('print-assets').upload(path,file);if(error){toast.error(error.message);return;}const reader=new FileReader();reader.onload=()=>{if(typeof reader.result==='string')update('logo',reader.result);};reader.readAsDataURL(file);}
 const numeric=(key:keyof Template,label:string,min:number,max:number)=> <label className="text-xs" key={key}>{label}<Input aria-label={label} type="number" min={min} max={max} step="0.5" value={Number(value[key])} disabled={!canEdit} onChange={e=>update(key,Number(e.target.value))}/></label>;
 if(value.elements?.length)return <div className="space-y-5">
 <fieldset disabled={!canEdit} className="flex flex-wrap items-end gap-4 rounded-lg border p-3">
  {numeric('width','Width (mm)',25,215.9)}{numeric('height','Height (mm)',25,279.4)}
 <label className="text-xs">Dealer logo (PNG/JPEG)<input aria-label="Approved dealership logo" className="mt-1 block" type="file" accept="image/png,image/jpeg" onChange={e=>logo(e.target.files?.[0])}/></label>
 {value.logo&&<Button variant="ghost" size="sm" onClick={()=>update('logo',undefined)}>Remove logo</Button>}
 <label className="text-xs">Font<select aria-label="Font" className="mt-1 block h-9 border rounded-md bg-background px-2" value={value.font} onChange={e=>update('font',e.target.value)}>{['Barlow','Archivo','Arial'].map(f=><option key={f}>{f}</option>)}</select></label>
  <div className="flex gap-2 items-center text-xs">Brand color{['orange','graphite','green','blue','red'].map(color=><Button aria-label={`${color} accent`} title={`${color} accent`} size="icon" variant={value.accent===color?'default':'outline'} key={color} onClick={()=>update('accent',color)}><span className={`size-4 rounded-full print-swatch-${color}`}/></Button>)}</div>
  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!!value.backgroundPhoto} onChange={e=>update('backgroundPhoto',e.target.checked)}/>Vehicle photo background</label>
 <p className="text-xs text-muted-foreground max-w-56">Photo boxes print each vehicle&apos;s own first approved photo; left blank if none.</p>
 </fieldset>
 <DesignStudio value={value} onChange={onChange} canEdit={canEdit}/>
 </div>;
 return <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
 <fieldset disabled={!canEdit} className="space-y-4 min-w-0">
 <div className="flex gap-1 flex-wrap">{(['label','sticker','sheet','sign'] as const).map(k=><Button key={k} size="sm" variant={value.kind===k?'default':'outline'} onClick={()=>onChange(preset(k))}>{({label:'Small QR',sticker:'Sticker',sheet:'Info sheet',sign:'Dealer sign'})[k]}</Button>)}</div>
 <div className="grid grid-cols-2 gap-2">{numeric('width','Width (mm)',25,215.9)}{numeric('height','Height (mm)',25,279.4)}{numeric('qrSize','QR size (mm)',20,100)}{numeric('qrX','QR X (mm)',0,215)}{numeric('qrY','QR Y (mm)',0,279)}{numeric('textX','Text X (mm)',0,215)}{numeric('textY','Text Y (mm)',0,279)}{numeric('textWidth','Text width (mm)',10,200)}{numeric('fontSize','Font size (pt)',8,36)}</div>
 <label className="block text-xs">Font<select aria-label="Font" className="mt-1 h-9 w-full border rounded-md bg-background px-2" value={value.font} onChange={e=>update('font',e.target.value)}>{['Barlow','Archivo','Arial'].map(f=><option key={f}>{f}</option>)}</select></label>
 <div className="flex gap-2">{['orange','graphite','green'].map(color=><Button aria-label={`${color} accent`} title={`${color} accent`} size="icon" variant={value.accent===color?'default':'outline'} key={color} onClick={()=>update('accent',color)}><span className={`size-4 rounded-full print-swatch-${color}`}/></Button>)}</div>
 <label className="block text-xs">Call to action<Input aria-label="Call to action" maxLength={160} value={value.cta} onChange={e=>update('cta',e.target.value)}/></label>
 <div className="grid grid-cols-2 gap-2 text-xs">{['price','stock_number','vin','mileage','exterior_color'].map(f=><label key={f} className="flex gap-2 items-center"><input type="checkbox" checked={value.fields.includes(f)} onChange={e=>update('fields',e.target.checked?[...value.fields,f]:value.fields.filter(v=>v!==f))}/>{f.replaceAll('_',' ')}</label>)}</div>
 <label className="block text-xs">Approved dealership logo<input aria-label="Approved dealership logo" className="mt-2 w-full" type="file" accept="image/png,image/jpeg" onChange={e=>logo(e.target.files?.[0])}/></label>
 <label className="block text-xs">Approved photo (fixed template image)<select aria-label="Approved template photo" className="mt-1 h-9 w-full border rounded-md bg-background px-2" defaultValue="" onChange={e=>selectPhoto(e.target.value)}><option value="">No photo / remove</option>{photos.map(p=><option key={p.id} value={p.id}>{p.caption??p.storage_path.split('/').at(-1)}</option>)}</select></label>
 {value.logo&&<Button variant="ghost" size="sm" onClick={()=>update('logo',undefined)}>Remove logo</Button>}
 </fieldset>
 <div className="min-w-0">
 <div className="mb-3 flex justify-between text-xs text-muted-foreground"><span>Live sticker proof · TEST</span><span>{value.width} × {value.height} mm · 300 DPI</span></div>
 <div className="print-proof-surface min-h-96 flex items-center justify-center overflow-auto border p-6">
 {preview&&!error&&<img ref={canvasRef} src={preview} alt="Synthetic sticker preview" className="max-w-full shadow-card" style={{width:`${value.width}mm`}} draggable={false}/>}</div>
 {error&&<p className="mt-2 text-destructive text-sm" role="alert">{error}</p>}
 {validateTemplate(value).map(e=><p key={e} className="text-destructive text-xs">{e}</p>)}
 </div></div>;
}
