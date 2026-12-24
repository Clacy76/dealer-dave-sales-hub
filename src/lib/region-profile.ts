/** Presentation only. Never used for account, pricing, permissions or lead routing. */
export type RegionId = 'us' | 'uk' | 'europe';
export type RegionProfile = {
  id: string; name: string; locale: string; currency: 'USD' | 'GBP' | 'EUR';
  distance: 'miles' | 'km'; status: 'existing' | 'preview' | 'coming-soon';
  terms: { postalCode: string; vehicleId: string; tradeIn: string; lot: string };
};
export const REGION_LINKS = [
  { id: 'us', name: 'United States', to: '/' },
  { id: 'uk', name: 'United Kingdom · Preview', to: '/uk' },
  { id: 'europe', name: 'Europe · Coming soon', to: '/europe' },
] as const;
export const US_PROFILE: RegionProfile = { id: 'us', name: 'United States', locale: 'en-US', currency: 'USD', distance: 'miles', status: 'existing', terms: { postalCode: 'ZIP code', vehicleId: 'VIN', tradeIn: 'trade-in', lot: 'lot' } };
export const UK_PROFILE: RegionProfile = { id: 'uk', name: 'United Kingdom', locale: 'en-GB', currency: 'GBP', distance: 'miles', status: 'preview', terms: { postalCode: 'UK postcode', vehicleId: 'registration plate', tradeIn: 'part-exchange', lot: 'forecourt' } };
const EUROPE_LOCALES: readonly (readonly [string, string, string])[] = [
  ['de', 'Germany', 'de-DE'], ['fr', 'France', 'fr-FR'], ['es', 'Spain', 'es-ES'],
  ['it', 'Italy', 'it-IT'], ['nl', 'Netherlands', 'nl-NL'], ['ie', 'Ireland', 'en-IE'],
];
export const EUROPE_COUNTRIES: readonly RegionProfile[] = EUROPE_LOCALES.map(([id, name, locale]) => ({ id, name, locale, currency: 'EUR', distance: 'km', status: 'coming-soon', terms: { postalCode: 'Postal code', vehicleId: 'Registration plate', tradeIn: 'Part-exchange', lot: 'Forecourt' } }));
