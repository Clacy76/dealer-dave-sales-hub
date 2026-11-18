/* HiLine-only first-party launcher. Public configuration only; no customer/CRM tokens. */
(()=>{
 'use strict';
 const origin='https://www.hilinemotorsinc.com',dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9';
 const chatOrigin='https://newlook.dealeriq.co',fallback=chatOrigin+'/talk/8024f169ea109987e14907f0eb65a5a2';
 if(location.origin!==origin||document.getElementById('hiline-dealeriq-dave'))return;
 const host=document.createElement('div');host.id='hiline-dealeriq-dave';const root=host.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=`:host{--chat-bg:#fff;--chat-ink:#17212b;--chat-primary:#0067c5;--chat-line:#b7c1ca;--chat-shadow:0 6px 28px #17212b33;font:16px Arial,sans-serif;color:var(--chat-ink)}*{box-sizing:border-box}.launcher{position:fixed;right:18px;bottom:20px;z-index:2147483000;min-height:48px;border:0;border-radius:6px;background:var(--chat-primary);color:var(--chat-bg);padding:12px 18px;font:inherit;cursor:pointer}.panel{position:fixed;right:18px;bottom:80px;z-index:2147483000;width:min(430px,calc(100vw - 24px));height:min(740px,calc(100dvh - 100px));background:var(--chat-bg);border:1px solid var(--chat-line);border-radius:6px;box-shadow:var(--chat-shadow);display:flex;flex-direction:column}.panel[hidden]{display:none}header{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-bottom:1px solid var(--chat-line)}a{color:var(--chat-primary);font-size:14px}button:focus-visible,a:focus-visible{outline:3px solid var(--chat-primary);outline-offset:3px}.close{border:0;background:transparent;color:var(--chat-ink);font-size:24px;min-width:44px;min-height:44px;cursor:pointer}iframe{border:0;width:100%;flex:1;min-height:0}footer{padding:8px 12px;font-size:14px}@media(max-width:480px){.panel{right:12px;bottom:78px;height:calc(100dvh - 100px)}}`;
 const launcher=document.createElement('button');launcher.className='launcher';launcher.textContent='Talk to Dave';launcher.setAttribute('aria-expanded','false');
 const panel=document.createElement('section');panel.className='panel';panel.hidden=true;panel.setAttribute('aria-label','HiLine Motors chat');
 const header=document.createElement('header');const title=document.createElement('strong');title.textContent='HiLine Motors - Dave';const close=document.createElement('button');close.className='close';close.textContent='\u00d7';close.setAttribute('aria-label','Close HiLine chat');header.append(title,close);
 const frame=document.createElement('iframe');frame.title='HiLine Motors DealerIQ Dave chat';frame.referrerPolicy='no-referrer';
 const footer=document.createElement('footer');const link=document.createElement('a');link.href=fallback;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open chat in a new window';footer.append(link);panel.append(header,frame,footer);root.append(style,launcher,panel);document.body.append(host);
 function vin(){
  // Prefer explicit website-provider VIN binding. Never scrape arbitrary visible text or infer from URL stock/IDs.
  const explicit=document.querySelector('[data-dealeriq-vin]');let candidate=explicit?.getAttribute('data-dealeriq-vin')||null;
  if(!candidate){const meta=[...document.querySelectorAll('[itemprop="vehicleIdentificationNumber"]')].map(n=>n.getAttribute('content')||n.textContent||'').map(v=>v.trim()).filter(Boolean);const unique=[...new Set(meta)];if(unique.length===1)candidate=unique[0];}
  if(!candidate){const found=[];function walk(x){if(!x||typeof x!=='object')return;if(Array.isArray(x)){x.forEach(walk);return;}if(typeof x.vehicleIdentificationNumber==='string')found.push(x.vehicleIdentificationNumber);if(x['@graph'])walk(x['@graph']);if(x.itemOffered)walk(x.itemOffered);}
   document.querySelectorAll('script[type="application/ld+json"]').forEach(s=>{try{walk(JSON.parse(s.textContent||''));}catch{}});const unique=[...new Set(found)];if(unique.length===1)candidate=unique[0];}
  return typeof candidate==='string'&&/^[A-HJ-NPR-Z0-9]{17}$/.test(candidate.trim().toUpperCase())?candidate.trim().toUpperCase():null;
 }
 window.addEventListener('message',event=>{if(event.origin!==chatOrigin||event.source!==frame.contentWindow||event.data?.type!=='dealeriq:ready')return;frame.contentWindow.postMessage({type:'dealeriq:website-context',dealer,vin:vin()},chatOrigin);});
 function hide(){panel.hidden=true;launcher.setAttribute('aria-expanded','false');launcher.focus();}
 launcher.addEventListener('click',()=>{if(!panel.hidden){hide();return;}panel.hidden=false;launcher.setAttribute('aria-expanded','true');if(!frame.getAttribute('src'))frame.src=chatOrigin+'/embed/hiline';close.focus();});close.addEventListener('click',hide);host.addEventListener('keydown',event=>{if(event.key==='Escape')hide();});
})();