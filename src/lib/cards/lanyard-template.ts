import roundel from "@/assets/signage/clay-cooley-volkswagen-roundel-clean.png.asset.json";

export const CLAY_LANYARD_DEALER = "9a8a1f4c-9214-4462-a0f4-74ce194f03f6";
export const CLAY_LANYARD_NAME = "Clay Cooley Volkswagen";
export type DealershipBadgeTemplate = "classic" | "clay-volkswagen";
export function lanyardTemplateFor(dealershipId?: string): DealershipBadgeTemplate {
  return dealershipId === CLAY_LANYARD_DEALER ? "clay-volkswagen" : "classic";
}
export function lanyardTemplateFields(template: DealershipBadgeTemplate, dealershipId?: string) {
  return template === "clay-volkswagen" && dealershipId === CLAY_LANYARD_DEALER
    ? { badgeTemplate: "clay-volkswagen" as const, badgeBrand: CLAY_LANYARD_NAME, badgeMark: roundel.url }
    : {};
}
