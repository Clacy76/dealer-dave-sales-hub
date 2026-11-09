import { describe,it,expect } from "vitest";
import { groundedBubble, maySpeak, bubbleSignature, quietHour, DEFAULT_BUBBLE_PREFS, type BubblePrefs } from "./bubbles";
import type { AttentionItem } from "./attention";
const item: AttentionItem = { key:"task:t", id:"t", kind:"task", tier:"overdue", title:"Private", reason:"", due:"", customerId:null, context:"", assignedTo:"me" };
describe("grounded bubble policy", () => {
  it("counts actual overdue tasks, not leads or fabricated calls",()=>{ const message=groundedBubble([item,{...item,key:"task:u",id:"u"}],"Playfully Snarky"); expect(message).toContain("2 overdue tasks"); expect(message).not.toContain("leads"); expect(message).not.toContain("Private"); });
  it("never asks for posting without actual post priority",()=>{ expect(groundedBubble([item],"Friendly")).not.toContain("post"); expect(groundedBubble([{...item,kind:"post",tier:"routine"}],"Friendly")).toContain("scheduled post"); });
  it("does not infer Dave or test drive from generic handoff",()=>{ const text=groundedBubble([{...item,kind:"handoff"}],"Friendly"); expect(text).toContain("customer"); expect(text).not.toContain("Dave"); expect(text).not.toContain("test drive"); });
  it("clear wording is limited to checked records",()=>{ expect(groundedBubble([],"Professional")).toContain("checked records"); expect(groundedBubble([],"Off/Quiet")).toBeNull(); });
  it("signature is order independent and changes only with meaningful item/tier",()=>{ expect(bubbleSignature([item,{...item,key:"task:u"}])).toBe(bubbleSignature([{...item,key:"task:u"},item])); expect(bubbleSignature([item])).not.toBe(bubbleSignature([{...item,tier:"routine"}])); });
  it("quiet hours cross midnight, equal hours disable quiet hours",()=>{ expect(quietHour(23,22,7)).toBe(true); expect(quietHour(6,22,7)).toBe(true); expect(quietHour(12,22,7)).toBe(false); expect(quietHour(12,0,0)).toBe(false); });
  it("cooldown, interruption, mute and snooze never permit nagging",()=>{ const prefs: BubblePrefs={...DEFAULT_BUBBLE_PREFS,quietStart:0,quietEnd:0}; expect(maySpeak(prefs,300000,12,0,false)).toBe(true); expect(maySpeak(prefs,299999,12,0,false)).toBe(false); expect(maySpeak(prefs,400000,12,0,true)).toBe(false); expect(maySpeak({...prefs,tone:"Off/Quiet"},400000,12,0,false)).toBe(false); expect(maySpeak({...prefs,snoozedUntil:500000},400000,12,0,false)).toBe(false); });
});