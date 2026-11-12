import { PROVIDERS, type ProviderId } from "./providers";

/** Presentation configuration only; database authorization and activation remain independent. */
export const DEALER_PROVIDER_ALLOWLIST: Readonly<Record<string, readonly ProviderId[]>> = {
  "18e41ad9-fe06-407b-9533-d02c7c1830b9": ["custom"], // DealerSync uses the existing custom adapter.
};

export function providerVisible(dealershipId: string, provider: string): boolean {
  const allowed = DEALER_PROVIDER_ALLOWLIST[dealershipId];
  return allowed ? allowed.some(id => id === provider) : PROVIDERS.some(p => p.id === provider);
}

export function visibleProviders(dealershipId: string) {
  return PROVIDERS.filter(p => providerVisible(dealershipId, p.id));
}