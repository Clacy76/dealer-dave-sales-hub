import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate } from '@/lib/release-gates';
import { comfortSchema } from './trade-up';
import { confirmTradeUp, decodeShopperVin, tradeUpBackend, tradeUpOffers, tradeUpRates } from './trade-up.server';

const access = { guest: z.string().regex(/^[a-f0-9]{32}$/).optional(), secret: z.string().regex(/^[a-f0-9]{64}$/) };
const token = z.string().regex(/^[a-f0-9]{16}$/);
const amount = z.number().finite().nonnegative().max(10_000_000).nullable();
const current = z.object({
  year: z.number().int().min(1900).max(2100).nullable(), make: z.string().trim().max(40), model: z.string().trim().max(40),
  vin: z.union([z.literal(''), z.string().regex(/^[A-HJ-NPR-Z0-9]{17}$/)]), miles: z.number().int().nonnegative().max(2_000_000).nullable(),
  condition: z.enum(['', 'excellent', 'good', 'fair', 'needs_work']), payoff: amount, payment: amount, remainingTerm: z.number().int().nonnegative().max(120).nullable(), improve: z.string().trim().max(160), comfort: comfortSchema.optional(),
});
const inputs = z.object({ down: z.number().finite().nonnegative().max(10_000_000), tax: amount, fees: amount, apr: z.number().min(0).max(36).nullable(), term: z.number().int().min(1).max(96).nullable(), tradeValue: amount });

/** Facts for the comparison: the selected same-store car, its VIN-decoded details, posted rates and the server's offer decision. Saves nothing. */
export const tradeUpOptions = createServerFn({ method: 'POST' }).inputValidator(d => z.object({ ...access, selected: token.nullable(), currentVin: current.shape.vin }).parse(d)).handler(async ({ data }) => {
  await (await import('@/lib/consumer/qr-entry.server')).requireSignAccess(data.secret, data.guest);
  requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, 'Customer chat');
  const b = tradeUpBackend(data.secret);
  const scope = await b.scope();
  const v = data.selected ? await b.vehicle(scope.dealerId, data.selected) : null;
  const [decided, rates, decoded] = await Promise.all([
    v ? tradeUpOffers(b, scope.dealerId, v, new Date().toISOString().slice(0, 10)) : Promise.resolve({ offers: [], rebate: 0 }),
    tradeUpRates(scope.dealerId), data.currentVin ? decodeShopperVin(data.currentVin) : Promise.resolve(null),
  ]);
  return { submitted: scope.submitted, vehicle: v ? { token: v.token, title: v.title, stock: v.stock, vin: v.vin, price: v.price, mileage: v.mileage, condition: v.condition, facts: v.facts, listed: v.listed } : null, currentDecoded: decoded, rates, offers: decided.offers, rebate: decided.rebate };
});
export type TradeUpOptions = Awaited<ReturnType<typeof tradeUpOptions>>;

/** Consented request for a manager to confirm the numbers, through the existing atomic sign submission. */
export const tradeUpConfirm = createServerFn({ method: 'POST' }).inputValidator(d => z.object({ ...access, selected: token.nullable(), current, inputs, contact: z.object({ name: z.string().trim().min(1).max(80), email: z.union([z.literal(''), z.string().email().max(200)]), phone: z.string().max(40) }), consent: z.literal(true) }).parse(d)).handler(async ({ data }) => {
  await (await import('@/lib/consumer/qr-entry.server')).requireSignAccess(data.secret, data.guest);
  requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, 'Customer submission');
  return confirmTradeUp(tradeUpBackend(data.secret), data);
});
