import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {stickerTemplateChoices} from '@/lib/print/sticker-presets';
import {renderDesign} from '@/lib/print/render';
import {samplePhoto} from '@/lib/print/sample-photo';
import {RICHARDSON_STICKER_DEALER,vehicleStickerName} from '@/lib/print/vehicle-sticker';
import type {Template,Layout} from '@/lib/print/model';
export function StickerTemplates({dealer,branding,canEdit,onApply,onBuiltIn,builtIn}:{dealer:string;branding:{logo:string|undefined;powered:string|undefined}|undefined;canEdit:boolean;onApply:(t:Template,l:Layout,name:string)=>void;onBuiltIn?:()=>void;builtIn?:Template|undefined}){
 const [previews,setPreviews]=useState<Record<string,string>>({});
 const choices=stickerTemplateChoices(dealer,branding?.logo,branding?.powered);
 const separateBuiltIn=dealer!==RICHARDSON_STICKER_DEALER;
 useEffect(()=>{let active=true;samplePhoto().then(async photo=>{const all=separateBuiltIn&&builtIn?[...choices,{id:'built-in',template:builtIn}]:choices;const images=await Promise.all(all.map(async ({id,template})=>[id,(await renderDesign(template,{id:'sample',title:'Sample SUV · Premium',dealer_name:'Your Dealership',stock_number:'SAMPLE',photo_data:photo,destination:'https://synthetic.invalid/TEST/vehicle'},true)).toDataURL()]));if(active)setPreviews(Object.fromEntries(images));}).catch(()=>{});return()=>{active=false;};},[dealer,branding,builtIn]);
 const builtInName=vehicleStickerName(dealer);
 return <section className="mb-6"><h2 className="mb-3 text-lg font-semibold">Sticker templates</h2><div className="grid gap-4 sm:grid-cols-3">{choices.map(({id,name,note,template,layout})=><article className="border rounded-md overflow-hidden" key={id}><div className="bg-muted p-3 aspect-[4/5] flex justify-center">{previews[id]&&<img src={previews[id]} alt={`${name} TEST template`} className="h-full max-w-full object-contain"/>}</div><div className="p-3"><h3 className="font-semibold text-sm">{name}</h3><p className="text-xs text-muted-foreground mb-2 min-h-4">{note??''}</p><Button className="w-full" disabled={!canEdit} variant="outline" onClick={()=>onApply(template,layout,name)}>Use template</Button></div></article>)}{separateBuiltIn&&onBuiltIn&&<article className="border rounded-md overflow-hidden flex flex-col"><div className="bg-muted p-3 aspect-[4/5] flex justify-center">{previews['built-in']&&<img src={previews['built-in']} alt={`${builtInName} TEST template`} className="h-full max-w-full object-contain"/>}</div><div className="p-3"><h3 className="font-semibold text-sm">{builtInName} · built-in</h3><p className="text-xs text-muted-foreground mb-2 min-h-4">QR in front of the car photo · Avery 94215</p><Button className="w-full" variant="outline" onClick={onBuiltIn}>Use template</Button></div></article>}</div></section>;
}
