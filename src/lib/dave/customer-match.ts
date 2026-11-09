import { monthlyPayment } from '@/lib/deals/math';
import type { DemoImage } from '@/lib/demo/inventory';

export type CustomerVehicle = { id: string; title: string; price: number | null; color: string | null; mileage: number | null; features: string[]; photo?: string; demoImage?: DemoImage | null };
export type ShoppingBudget = { monthly: number | null; down: number | null; apr: number | null; months: number | null; maxPrice: number | null; keywords: string; color: string };
export const emptyBudget: ShoppingBudget = { monthly: null, down: null, apr: null, months: null, maxPrice: null, keywords: '', color: '' };
export function creditReviewRequired(score: number | null): boolean {
  return score !== null && Number.isInteger(score) && score >= 300 && score < 600;
}
export function illustrativePayment(price: number | null, b: ShoppingBudget): number | null {
  if (price === null || !Number.isFinite(price) || price < 0 || b.down === null || b.apr === null || b.months === null) return null;
  if (![b.down,b.apr,b.months].every(Number.isFinite) || b.down < 0 || b.apr < 0 || b.apr > 36 || !Number.isInteger(b.months) || b.months < 1 || b.months > 96) return null;
  return monthlyPayment(Math.max(0,price-b.down), b.apr, b.months);
}
export function matchVehicles(vehicles: CustomerVehicle[], b: ShoppingBudget) {
  const words=b.keywords.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return vehicles.filter(v => words.every(w => `${v.title} ${v.features.join(' ')}`.toLowerCase().includes(w))
    && (!b.color || Boolean(v.color?.toLowerCase().includes(b.color.toLowerCase())))
    && (b.maxPrice===null || (v.price!==null && v.price<=b.maxPrice))
    && (b.monthly===null || (illustrativePayment(v.price,b)!==null && Number(illustrativePayment(v.price,b))<=b.monthly)))
    .sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));
}
/** Only customer-stated values; a monthly budget is never treated as a purchase price. */
export function budgetFromMessage(message: string, previous: ShoppingBudget): ShoppingBudget {
  if (/start over|clear filters|any vehicle/i.test(message)) return {...emptyBudget};
  const b={...previous};
  const amount=(pattern:RegExp)=>{const m=message.match(pattern);return m?.[1]?Number(m[1].replace(/,/g,''))*(m[2]?.toLowerCase()==='k'?1000:1):null;};
  const monthly=amount(/\$?([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/\s*mo|per month|a month|monthly)/i);
  const down=amount(/\$?([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:down|down payment)/i);
  const apr=amount(/([\d.]+)\s*()%(?:\s*apr)?/i);
  const months=amount(/(\d+)\s*()(?:months|month term)/i);
  const price=amount(/(?:under|below|up to)\s*\$?([\d,]+(?:\.\d+)?)\s*(k)?(?!\s*(?:per month|a month|monthly|\/mo))\b/i);
  if(monthly!==null)b.monthly=monthly;if(down!==null)b.down=down;if(apr!==null)b.apr=apr;if(months!==null)b.months=months;
  if(price!==null&&monthly===null)b.maxPrice=price;
  const color=message.match(/\b(black|white|silver|gray|grey|red|blue|green|yellow)\b/i);if(color?.[1])b.color=color[1];
  const words=message.match(/\b(honda|toyota|ford|chevrolet|hyundai|kia|mazda|subaru|volkswagen|nissan|jeep|accord|camry|tiguan|rogue|tucson|suv|sedan|truck|coupe|pickup|cr-v|cx-5|f-150|equinox|telluride|outback)\b/gi);
  if(words?.length)b.keywords=[...new Set(words.map(w=>w.toLowerCase()))].join(' ');
  return b;
}