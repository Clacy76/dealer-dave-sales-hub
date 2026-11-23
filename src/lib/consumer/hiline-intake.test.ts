import {describe,it,expect} from 'vitest';
import {contactPhone,hiLineContactSchema,isHiLineWebsite} from './hiline-intake';
import {HILINE_EMBED_SIGN} from '@/lib/dave/website-embed';
describe('Hi Line website required contact rules',()=>{
 it('requires phone before chat',()=>expect(hiLineContactSchema.safeParse({name:'Pat',consent:true}).success).toBe(false));
 it('requires affirmative dealer contact consent',()=>expect(hiLineContactSchema.safeParse({name:'Pat',phone:'2145550123',consent:false}).success).toBe(false));
 it('validates contact phone without claiming SMS verification',()=>{expect(contactPhone('(214) 555-0123')).toBe('+12145550123');expect(()=>contactPhone('not a phone')).toThrow();expect(()=>contactPhone('123')).toThrow();});
 it('only applies to exact Hi Line website source',()=>{expect(isHiLineWebsite({kind:'sign',token:HILINE_EMBED_SIGN,source:'website'})).toBe(true);expect(isHiLineWebsite({kind:'sign',token:HILINE_EMBED_SIGN,source:'qr'})).toBe(false);expect(isHiLineWebsite({kind:'sign',token:'0'.repeat(32),source:'website'})).toBe(false);});
});
