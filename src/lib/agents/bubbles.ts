import type { AttentionItem } from "./attention";
export const BUBBLE_TONES = ["Professional", "Friendly", "Playfully Snarky", "Off/Quiet"] as const;
export type BubbleTone = typeof BUBBLE_TONES[number];
export type BubblePrefs = { tone: BubbleTone; snoozedUntil: number; quietStart: number; quietEnd: number };
export const DEFAULT_BUBBLE_PREFS: BubblePrefs = { tone: "Playfully Snarky", snoozedUntil: 0, quietStart: 22, quietEnd: 7 };
export function cleanBubblePrefs(value: unknown): BubblePrefs {
  const o = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const hour = (v: unknown, fallback: number) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 23 ? v : fallback;
  return { tone: BUBBLE_TONES.find(t => t === o["tone"]) ?? DEFAULT_BUBBLE_PREFS.tone, snoozedUntil: typeof o["snoozedUntil"] === "number" && Number.isFinite(o["snoozedUntil"]) ? o["snoozedUntil"] : 0, quietStart: hour(o["quietStart"],22), quietEnd: hour(o["quietEnd"],7) };
}
export function quietHour(hour: number, start: number, end: number) { return start === end ? false : start < end ? hour >= start && hour < end : hour >= start || hour < end; }
export function bubbleSignature(items: AttentionItem[]) { return items.map(i => `${i.key}:${i.tier}`).sort().join("|") || "clear"; }
export function maySpeak(prefs: BubblePrefs, now: number, hour: number, last: number, interrupted: boolean) { return prefs.tone !== "Off/Quiet" && now >= prefs.snoozedUntil && !quietHour(hour,prefs.quietStart,prefs.quietEnd) && !interrupted && now-last >= 300000; }
export function groundedBubble(items: AttentionItem[], tone: BubbleTone): string | null {
  if (tone === "Off/Quiet") return null;
  const playful = tone === "Playfully Snarky", friendly = tone === "Friendly";
  if (items.some(i => i.kind === "handoff")) return playful ? "Psst, superstar—a customer is waiting for a person. Let's give them our attention." : friendly ? "A customer needs a person. Let's take a look together." : "An unresolved customer handoff needs attention.";
  const overdue = items.filter(i => i.kind === "task" && i.tier === "overdue").length;
  if (overdue) return playful ? `Hey, superstar! ${overdue} overdue task${overdue === 1 ? " isn't" : "s aren't"} going to finish ${overdue === 1 ? "itself" : "themselves"} 😏` : friendly ? `Let's tackle ${overdue} overdue task${overdue === 1 ? "" : "s"} together.` : `${overdue} open task${overdue === 1 ? " is" : "s are"} overdue.`;
  if (items.some(i => i.kind === "post")) return playful ? "Psst… that scheduled post is waiting for review. A little polish before its debut?" : friendly ? "Your scheduled post has a review waiting. Let's take a look." : "A scheduled social post is awaiting review.";
  if (items.length) return playful ? "A little upcoming work, superstar. Future-you will appreciate a head start." : friendly ? "There's upcoming work to review when you're ready." : "Upcoming workspace items are ready for review.";
  return playful ? "Look at you—no priorities in the checked records. Don't let it go to your head 😉" : friendly ? "No priorities in the checked records. Nice work!" : "No unresolved priorities in the checked records.";
}