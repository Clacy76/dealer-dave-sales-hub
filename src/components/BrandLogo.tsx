import logo from "@/assets/dealeriq-platform-silver-logo.png.asset.json";
import carIcon from "@/assets/dealeriq-silver-car-icon.png.asset.json";
import { cn } from "@/lib/utils";

/** Approved silver DealerIQ product logo "DealerIQ Platform" (2045×272, trimmed). Never use for dealer logos. */
export function BrandLogo({ className, plate = false }: { className?: string; plate?: boolean }) {
  const img = <img src={logo.url} alt="DealerIQ Platform" width={2045} height={272} className={cn("h-7 w-auto object-contain", !plate && className)} draggable={false} />;
  return plate ? <span className={cn("inline-flex items-center rounded-lg bg-sidebar px-3 py-1.5 ring-1 ring-sidebar-border", className)}>{img}</span> : img;
}

/** Car-only badge for square/compact spots; keeps its own aspect ratio. */
export function BrandIcon({ className }: { className?: string }) {
  return <img src={carIcon.url} alt="" aria-hidden="true" width={574} height={602} className={cn("h-7 w-auto object-contain", className)} draggable={false} />;
}
