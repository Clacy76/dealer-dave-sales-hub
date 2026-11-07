import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {stickerPreset,stickerSheet,STICKER_STYLES,STYLE_NAMES} from '@/lib/print/sticker-presets';
import {renderDesign} from '@/lib/print/render';
import {samplePhoto} from '@/lib/print/sample-photo';
import type {Template,Layout} from '@/lib/print/model';
export function StickerTemplates({canEdit,onApply}:{canEdit:boolean;onApply:(t:Template,l:Layout,name:string)=>void}){
 const [previews,setPreviews]=useState<Record<string,string>>({});
 useEffect(()=>{let active=true;samplePhoto().then(async photo=>{const images=await Promise.all(STICKER_STYLES.map(async style=>[style,(await renderDesign(stickerPreset(style),{id:'sample',title:'Sample SUV · Premium',dealer_name:'Your Dealership',price:32900,photo_data:photo,destination:'https://synthetic.invalid/TEST/vehicle'},true)).toDataURL()]));if(active)setPreviews(Object.fromEntries(images));}).catch(()=>{});return()=>{active=false;};},[]);
 return <section className="mb-6"><h2 className="mb-3 text-lg font-semibold">Sticker templates</h2><div className="grid gap-4 sm:grid-cols-3">{STICKER_STYLES.map(style=><article className="border rounded-md overflow-hidden" key={style}><div className="bg-muted p-3 aspect-[4/5] flex justify-center">{previews[style]&&<img src={previews[style]} alt={`${STYLE_NAMES[style]} TEST template`} className="h-full max-w-full object-contain"/>}</div><div className="p-3"><h3 className="font-semibold text-sm mb-2">{STYLE_NAMES[style]}</h3><Button className="w-full" disabled={!canEdit} variant="outline" onClick={()=>onApply(stickerPreset(style),stickerSheet,STYLE_NAMES[style])}>Use template</Button></div></article>)}</div></section>;
}