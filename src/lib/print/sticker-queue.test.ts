import {describe,it,expect} from 'vitest';
import {matchesStickerQueue,isPublicStickerVehicle} from './sticker-queue';
const old={vehicle_id:'old',arrival_at:null,generated_at:null,printed_at:null};
describe('incremental sticker queue',()=>{
 it('does not label prior inventory as new arrivals',()=>expect(matchesStickerQueue(old,'new')).toBe(false));
 it('keeps unconfirmed PDF output in needs stickers',()=>expect(matchesStickerQueue({...old,generated_at:'2026-11-18'},'needs')).toBe(true));
 it('only excludes team-confirmed printed stickers',()=>expect(matchesStickerQueue({...old,printed_at:'2026-11-18'},'needs')).toBe(false));
 it('includes newly inserted unprinted vehicles',()=>expect(matchesStickerQueue({...old,arrival_at:'2026-11-19'},'new')).toBe(true));
 it('keeps reprints available through All',()=>expect(matchesStickerQueue({...old,printed_at:'2026-11-18'},'all')).toBe(true));
 it('excludes hidden and nonpublic vehicles',()=>{expect(isPublicStickerVehicle({status:'hidden',public_visible:true})).toBe(false);expect(isPublicStickerVehicle({status:'available',public_visible:false})).toBe(false);});
 it('excludes unknown queue reads rather than guessing',()=>expect(matchesStickerQueue(undefined,'needs')).toBe(false));
});