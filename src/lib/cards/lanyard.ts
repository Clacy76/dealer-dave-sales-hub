import { businessCardUrl } from "./card-url";
import type { BadgeData } from "@/lib/sales/lanyard";

export type DealershipLanyardCard = {
  user_id: string;
  token: string;
  display_name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
};

/** Uses the existing dealership card, never the internal Sales /meet destination. */
export function dealershipBadge(card: DealershipLanyardCard, dealershipName: string, photo: string | null = null): BadgeData {
  return { ...card, photo, qrUrl: businessCardUrl(card.token), dealershipName };
}