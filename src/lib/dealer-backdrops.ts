import richardson from "@/assets/clay-cooley-vw-richardson-showroom.png.asset.json";

/** Owner-supplied Modern dashboard backdrops, keyed by the dealership's permanent id (never its name).
 *  Stores not listed here keep the shared showroom backdrop. Presentation only. */
const BACKDROPS: Readonly<Record<string, { src: string; width: number; height: number }>> = {
  // Clay Cooley VW of Richardson
  "9a8a1f4c-9214-4462-a0f4-74ce194f03f6": { src: richardson.url, width: 1846, height: 852 },
};

export function dealerBackdrop(dealershipId: string | undefined) {
  return dealershipId ? BACKDROPS[dealershipId] ?? null : null;
}
