import type { WebsiteEmbed } from './website-embed';

export type PublicBrowseInput = { offset: number; selected: string | null; filters: { text: string; body: string; maxPrice: number | null; sort: 'recommended' | 'price_asc' | 'price_desc' } };
type Listed = { token: string; title: string; vin: string | null; stock: string | null; price: number | null; mileage: number | null; seats: number | null; body: string | null; photo: string | null };
/** The only fields a signed-out website visitor receives for a car. */
const view = (v: Listed) => ({ token: v.token, title: v.title, vin: v.vin, stock: v.stock, price: v.price, mileage: v.mileage, seats: v.seats, body: v.body, photo: v.photo, lastSeen: null });

/**
 * Public browsing for a reviewed website embed, before any sign-in: only that embed's own store, only cars the store
 * shows to customers (available, public, not missing) and only customer-facing fields with approved photos.
 * The store comes from the reviewed embed entry, never from the request; a car from another store is never returned.
 */
export async function publicStoreInventory(embed: WebsiteEmbed, maxAgeHours: number, input: PublicBrowseInput) {
  const { storeInventory } = await import('./shopping.server');
  const scope = { dealerId: embed.dealer, dealer: embed.dealerName, originalToken: null, transcript: [], salesperson: null, maxAge: maxAgeHours, test: false, signChatId: null };
  const filters = { text: input.filters.text, minSeats: null, body: input.filters.body, maxPrice: input.filters.maxPrice, maxMileage: null, sort: input.filters.sort };
  const read = (selected: string | null) => storeInventory(scope, filters, selected, input.offset);
  // An unknown, sold or other-store pick is simply not featured.
  const r = input.selected ? await read(input.selected).catch(() => read(null)) : await read(null);
  return { vehicles: r.vehicles.map(view), featured: r.active ? view(r.active) : null, total: r.total, complete: r.complete, liveVerified: r.liveVerified };
}
