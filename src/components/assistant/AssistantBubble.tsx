import { useEffect, useRef, useState } from "react";
import { MessageCircle, VolumeX, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import type { AttentionItem } from "@/lib/agents/attention";
import { BUBBLE_TONES, bubbleSignature, cleanBubblePrefs, groundedBubble, maySpeak, DEFAULT_BUBBLE_PREFS, type BubblePrefs } from "@/lib/agents/bubbles";
export function AssistantBubble({ items, dealershipId, ready, blocked, onOpen }: { items: AttentionItem[]; dealershipId: string; ready: boolean; blocked: boolean; onOpen: () => void }) {
  const { user } = useAuth();
  const key = user ? `diq-bubble:${user.id}:${dealershipId}` : "";
  const [prefs,setPrefs]=useState(DEFAULT_BUBBLE_PREFS), [loaded,setLoaded]=useState(false), [text,setText]=useState<string|null>(null);
  const signature=bubbleSignature(items);
  const sessionSeen=useRef<{last:number;seen:string[]}>({last:0,seen:[]});
  useEffect(()=>{ setLoaded(false); setText(null); sessionSeen.current={last:0,seen:[]}; try { setPrefs(cleanBubblePrefs(JSON.parse(localStorage.getItem(key)||"{}"))); } catch {setPrefs(DEFAULT_BUBBLE_PREFS);} setLoaded(true); },[key]);
  function save(next: BubblePrefs) {setPrefs(next);setText(null);try{localStorage.setItem(key,JSON.stringify(next));}catch{/* This visit only. */}}
  useEffect(()=>{
    setText(null);
    if(!loaded||!ready||!key) return;
    const check=()=>{
      const active=document.activeElement;
      const editing=active instanceof HTMLElement && (active.matches("input,textarea,select")||active.isContentEditable);
      const playing=[...document.querySelectorAll("audio,video")].some(el => el instanceof HTMLMediaElement && !el.paused);
      if(document.hidden || blocked || editing || playing || document.querySelector('[role="dialog"]')){setText(null);return;}
      let {last,seen}=sessionSeen.current;
      try{const state=JSON.parse(localStorage.getItem(`${key}:seen`)||"{}");last=Math.max(last,Number(state.last)||0);seen=[...new Set([...seen,...(Array.isArray(state.seen)?state.seen.filter((v:unknown)=>typeof v==="string"):[])])];}catch{/* Use visit state. */}
      const now=Date.now();
      if(seen.includes(signature)||!maySpeak(prefs,now,new Date(now).getHours(),last,false)) return;
      setText(groundedBubble(items,prefs.tone));
      sessionSeen.current={last:now,seen:[...seen,signature].slice(-100)};
      try{localStorage.setItem(`${key}:seen`,JSON.stringify({last:now,seen:[...seen,signature].slice(-100)}));}catch{/* No persistent nag state available. */}
    };
    const silence=()=>setText(null);
    const focus=(event: FocusEvent)=>{const target=event.target;if(target instanceof HTMLElement && (target.matches("input,textarea,select")||target.isContentEditable))silence();};
    check();const interval=setInterval(check,5000);document.addEventListener("focusin",focus);document.addEventListener("play",silence,true);return()=>{clearInterval(interval);document.removeEventListener("focusin",focus);document.removeEventListener("play",silence,true);};
    // Signature, not five-second record object refreshes, controls bubble lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[loaded,ready,key,signature,prefs,blocked]);
  useEffect(()=>{if(!text)return;const timer=setTimeout(()=>setText(null),14000);return()=>clearTimeout(timer);},[text]);
  return <div className="space-y-1">
    <div className="assistant-speech-slot" aria-live="polite" aria-atomic="true">
      {text ? <div className="assistant-speech-bubble flex items-start gap-1"><Button variant="ghost" onClick={()=>{setText(null);onOpen();}} className="h-auto min-h-11 min-w-0 flex-1 whitespace-normal px-2 py-2 text-left text-xs leading-snug">{text}</Button><Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Dismiss speech bubble only" onClick={()=>setText(null)}><X className="size-3"/></Button></div> : <p className="py-2 text-sm">Hello! What can I help you with today?</p>}
    </div>
    <details className="text-xs text-muted-foreground"><summary className="cursor-pointer"><MessageCircle className="mr-1 inline size-3"/>Bubble preferences · This browser</summary><div className="space-y-2 py-2">
      <label className="flex items-center justify-between gap-2">My tone<select aria-label="My assistant bubble tone" value={prefs.tone} onChange={e=>save({...prefs,tone:cleanBubblePrefs({tone:e.target.value}).tone})} className="min-h-9 max-w-44 rounded-md border border-input bg-background px-2 text-foreground">{BUBBLE_TONES.map(t=><option key={t}>{t}</option>)}</select></label>
      <div className="flex flex-wrap gap-1"><Button variant="outline" size="sm" onClick={()=>save({...prefs,snoozedUntil:Date.now()+3600000})}><Clock className="size-3"/>Quiet bubbles 1h</Button><Button variant="outline" size="sm" onClick={()=>save({...prefs,tone:"Off/Quiet"})}><VolumeX className="size-3"/>Mute bubbles</Button></div>
      <div className="flex flex-wrap items-center gap-2">Quiet hours (device time){(["quietStart","quietEnd"] as const).map(field=><label key={field}>{field==="quietStart"?"From":"To"}<input aria-label={field==="quietStart"?"Bubble quiet start hour":"Bubble quiet end hour"} type="number" min={0} max={23} value={prefs[field]} onChange={e=>save({...prefs,[field]:Math.min(23,Math.max(0,Number(e.target.value)))})} className="ml-1 h-9 w-14 rounded-md border border-input bg-background px-1 text-foreground"/></label>)}</div>
      <p>Equal hours disables quiet hours. Bubble preferences never resolve or snooze actual tasks. Dealer-wide tone settings await approved storage.</p>
    </div></details>
  </div>;
}