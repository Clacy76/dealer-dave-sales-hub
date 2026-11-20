import {describe,it,expect,vi,afterEach} from 'vitest';
import {readFileSync} from 'node:fs';
const script=readFileSync('public/hiline-dave.js','utf8');
function run(origin:string,markup=''){
 document.body.innerHTML=markup;vi.stubGlobal('location',{origin});window.eval(script);return {window};
}
afterEach(()=>{vi.unstubAllGlobals();document.body.innerHTML='';});
describe('HiLine website launcher',()=>{
 it('delegates microphone and playback only to its fixed chat iframe',()=>{run('https://www.hilinemotorsinc.com');const root=document.getElementById('hiline-dealeriq-dave')?.shadowRoot;const frame=root?.querySelector('iframe');expect(frame?.getAttribute('allow')).toBe('microphone; autoplay');root?.querySelector<HTMLButtonElement>('.launcher')?.click();expect(frame?.getAttribute('src')).toBe('https://newlook.dealeriq.co/embed/hiline');});
 it('creates nothing on unapproved sites',()=>{const d=run('https://other.test');expect(d.window.document.getElementById('hiline-dealeriq-dave')).toBeNull();});
 it('does not duplicate on repeat install',()=>{const d=run('https://www.hilinemotorsinc.com');d.window.eval(script);expect(d.window.document.querySelectorAll('#hiline-dealeriq-dave')).toHaveLength(1);});
 it('opens only after explicit click and closes without resetting the frame',()=>{const d=run('https://www.hilinemotorsinc.com');const root=d.window.document.getElementById('hiline-dealeriq-dave')?.shadowRoot;const f=root?.querySelector('iframe');expect(f?.getAttribute('src')).toBeNull();root?.querySelector<HTMLButtonElement>('.launcher')?.click();expect(f?.getAttribute('src')).toBe('https://newlook.dealeriq.co/embed/hiline');root?.querySelector<HTMLButtonElement>('.close')?.click();expect(root?.querySelector('section')?.hidden).toBe(true);expect(f?.getAttribute('src')).toContain('/embed/hiline');});
});