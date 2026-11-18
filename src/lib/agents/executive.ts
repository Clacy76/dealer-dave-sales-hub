export const EXECUTIVE_TOOLS = {
  academy: { label: "DealerIQ Academy", mode: "read" },
  gameplan: { label: 'Game Plan of the Day', mode: 'read' },
  team: { label: "Add salespeople", mode: "review" },
  inventory: { label: "Find vehicle", mode: "read" },
  activity: { label: "Customers talking to Dave", mode: "read" },
  appointments: { label: "Today's appointments", mode: "read" },
  pipeline: { label: "Summarize pipeline", mode: "read" },
  marketing: { label: "Draft Facebook ad", mode: "draft" },
  lead: { label: "Add a lead", mode: "review" },
  followup: { label: "Follow up with customer", mode: "review" },
  schedule: { label: "Book appointment", mode: "review" },
  qr: { label: "Create QR stickers", mode: "review" },
  unavailable: { label: "Unavailable action", mode: "blocked" },
} as const;
export type ExecutiveTool = keyof typeof EXECUTIVE_TOOLS;
export function resolveExecutiveTool(message: string): ExecutiveTool {
  const m = message.toLowerCase();
  if (/academy|training|enrolled|certification|course|lesson|learning progress/.test(m)) return "academy";
  if (/onboard|invite|invitation|new hire|sales team|add (a |my |new )?(sales ?(person|people|rep|man|men)|reps?|staff|team|employee|teammate|consultant)|set (up|people) up|sign (up|on) (my |the )?(sales|staff|team|people|salespeople)/.test(m)) return "team";
  if (/\bbook|schedule/.test(m) && !/publish|delete|payment|credit/.test(m)) return "schedule";
  if (/publish|send (sms|email|text)|delete|payment|credit|finance decision/.test(m)) return "unavailable";
  if (/game ?plan|daily priorit|assigned target|my targets|today.?s targets/.test(m)) return 'gameplan';
  if (/facebook|instagram|linkedin|social post|\bad\b|marketing/.test(m)) return "marketing";
  if (/add.*lead|create.*lead/.test(m)) return "lead";
  if (/dave|customer.*talk|handoff|inbox/.test(m)) return "activity";
  if (/follow.?up/.test(m)) return "followup";
  if (/schedule|book|test drive|set (up )?an? appointment|make an? appointment/.test(m)) return "schedule";
  if (/appointment|calendar/.test(m)) return "appointments";
  if (/pipeline|deal summary/.test(m)) return "pipeline";
  if (/qr|sticker|print/.test(m)) return "qr";
  if (/find|vehicle|inventory|stock|vin/.test(m)) return "inventory";
  return "unavailable";
}
export type InventoryFact = { id: string; year: number | null; make: string | null; model: string | null; trim_level: string | null; stock_number: string | null; vin: string | null; price: number | null; status: string };
export function resolveVehicles<T extends InventoryFact>(message: string, vehicles: T[]): T[] {
  const m = message.toLowerCase();
  const exact = vehicles.filter(v => [v.stock_number, v.vin].some(s => s && m.includes(s.toLowerCase())));
  if (exact.length) return exact;
  const years: string[] = m.match(/\b(?:19|20)\d{2}\b/g) ?? [];
  const named = vehicles.filter(v => [v.make, v.model].some(s => s && m.includes(s.toLowerCase())));
  return named.filter(v => !years.length || years.includes(String(v.year)));
}
export function factualAd(v: InventoryFact) {
  const title = [v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ");
  return `${title}\n${v.price == null ? "Price available on request." : `Listed price: ${v.price.toLocaleString("en-US", { style: "currency", currency: "USD" })}.`}\n${v.status === "available" ? "Ask our team about a test drive." : "Confirm availability with our team before arranging a visit."}\nContact the dealership for current pricing, applicable taxes and fees. Draft for human review; not published.`;
}