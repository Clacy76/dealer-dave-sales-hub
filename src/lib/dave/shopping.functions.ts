import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate } from '@/lib/release-gates';
const entry = z.discriminatedUnion('kind', [z.object({kind:z.literal('vehicle'),access:z.string().regex(/^[a-f0-9]{64}$/)}),z.object({kind:z.literal('sign'),access:z.string().regex(/^[a-f0-9]{64}$/)}),z.object({kind:z.literal('card'),access:z.string().regex(/^[a-z0-9]{8,32}$/)})]);
export const shoppingFilterSchema = z.object({ text:z.string().max(200),minSeats:z.number().int().min(1).max(50).nullable(),body:z.string().max(40),maxPrice:z.number().finite().nonnegative().max(10000000).nullable(),maxMileage:z.number().finite().nonnegative().max(2000000).nullable() });
export const shoppingSearch = createServerFn({method:'POST'}).inputValidator(d=>z.object({entry,filters:shoppingFilterSchema,selected:z.string().regex(/^[a-f0-9]{16}$/).nullable().optional()}).parse(d)).handler(async({data})=>{
  requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED,'Customer chat');
  const {shoppingInventory}=await import('./shopping.server');
  const {ctx,...r}=await shoppingInventory(data.entry,data.filters,data.selected);
  return {...r,dealer:ctx.dealer,salesperson:ctx.salesperson};
});