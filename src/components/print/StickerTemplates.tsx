import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {stickerPreset,stickerSheet,STICKER_STYLES,STYLE_NAMES,hilinePriceSticker,HILINE_PRICE_STICKER_NAME} from '@/lib/print/sticker-presets';
import {renderDesign} from '@/lib/print/render';
import {samplePhoto} from '@/lib/print/sample-photo';
import type {Template,Layout} from '@/lib/print/model';
export function StickerTemplates({dealer,branding,canEdit,onApply}:{dealer:string;branding:{logo:string|undefined;powered:string|undefined}|undefined;canEdit:boolean;onApply:(t:Template,l:Layout,name:string)=>void}){
 const [previews,setPreviews]=useState<Record<string,string>>({});
 const branded=hilinePriceSticker(dealer,branding?.logo,branding?.powered);
 const choices=[...(branded?[{id:'hiline-price',name:HILINE_PRICE_STICKER_NAME,template:branded}]:[]),...STICKER_STYLES.map(style=>({id:style,name:STYLE_NAMES[style],template:stickerPreset(style)}))];
 useEffect(()=>{let active=true;samplePhoto().then(async photo=>{const branded=hilinePriceSticker(dealer,branding?.logo,branding?.powered);const templates=[...(branded?[{id:'hiline-price',template:branded}]:[]),...STICKER_STYLES.map(style=>({id:style,template:stickerPreset(style)}))];const images=await Promise.all(templates.map(async ({id,template})=>[id,(await renderDesign(template,{id:'sample',title:'Sample SUV · Premium',dealer_name:'Your Dealership',price:32900,photo_data:photo,destination:'https://synthetic.invalid/TEST/vehicle'},true)).toDataURL()]));if(active)setPreviews(Object.fromEntries(images));}).catch(()=>{});return()=>{active=false;};},[dealer,branding]);
 return <section className="mb-6"><h2 className="mb-3 text-lg font-semibold">Sticker templates</h2><div className="grid gap-4 sm:grid-cols-3">{choices.map(({id,name,template})=><article className="border rounded-md overflow-hidden" key={id}><div className="bg-muted p-3 aspect-[4/5] flex justify-center">{previews[id]&&<img src={previews[id]} alt={`${name} TEST template`} className="h-full max-w-full object-contain"/>}</div><div className="p-3"><h3 className="font-semibold text-sm mb-2">{name}</h3><Button className="w-full" disabled={!canEdit} variant="outline" onClick={()=>onApply(template,stickerSheet,name)}>Use template</Button></div></article>)}</div></section>;
}