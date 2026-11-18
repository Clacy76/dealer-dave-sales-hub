export type StickerState = {vehicle_id:string;arrival_at:string|null;generated_at:string|null;printed_at:string|null};
export type StickerFilter = 'all'|'new'|'needs'|'generated'|'printed';
export const isPublicStickerVehicle = (v:{status:string;public_visible:boolean}) => v.status==='available'&&v.public_visible;
/** New means first added after queue rollout, not model year, feed update or physical stock age. */
export function matchesStickerQueue(state:StickerState|undefined,filter:StickerFilter):boolean{
 if(filter==='all')return true;
 if(!state)return false;
 if(filter==='new')return Boolean(state.arrival_at&&!state.printed_at);
 if(filter==='needs')return !state.printed_at;
 if(filter==='generated')return Boolean(state.generated_at&&!state.printed_at);
 return Boolean(state.printed_at);
}
export function stickerStateLabel(state:StickerState|undefined){
 return state?.printed_at?'Printed · team confirmed':state?.generated_at?'Generated · printing not confirmed':'Needs stickers · no confirmed print';
}