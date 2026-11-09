import { useState } from "react";
import { Car, LoaderCircle } from "lucide-react";
import coupe from "@/assets/floating-concept-coupe.webp";
import suv from "@/assets/demo-concept-suv.jpg";
import pickup from "@/assets/demo-concept-pickup.jpg";
import accord from "@/assets/demo-honda-accord.jpg";
import camry from "@/assets/demo-toyota-camry.jpg";
import f150 from "@/assets/demo-ford-f150.jpg";
import equinox from "@/assets/demo-chevrolet-equinox.jpg";
import tucson from "@/assets/demo-hyundai-tucson.jpg";
import telluride from "@/assets/demo-kia-telluride.jpg";
import cx5 from "@/assets/demo-mazda-cx5.jpg";
import outback from "@/assets/demo-subaru-outback.jpg";
import tiguan from "@/assets/demo-volkswagen-tiguan.jpg";
import rogue from "@/assets/demo-nissan-rogue.jpg";
import grandCherokee from "@/assets/demo-jeep-grand-cherokee.jpg";
import type { DemoVehicle } from "@/lib/demo/inventory";

const images = { "honda-accord": accord, "toyota-camry": camry, "ford-f150": f150, "chevrolet-equinox": equinox, "hyundai-tucson": tucson, "kia-telluride": telluride, "mazda-cx5": cx5, "subaru-outback": outback, "volkswagen-tiguan": tiguan, "nissan-rogue": rogue, "jeep-grand-cherokee": grandCherokee, concept: coupe, "concept-suv": suv, "concept-pickup": pickup };

export function DemoVehiclePhoto({ vehicle }: { vehicle: DemoVehicle }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = vehicle.image ? images[vehicle.image] : undefined;
  return <div className="relative flex aspect-video flex-col items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
    {src && !failed ? <>
      <img src={src} alt={`SYNTHETIC SAMPLE — fictional ${vehicle.make} ${vehicle.model}, not real inventory`} width={1200} height={800} loading="lazy" className="size-full object-contain" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
      {!loaded && <LoaderCircle aria-label="Loading demo image" className="absolute size-6 animate-spin motion-reduce:animate-none" />}
      <span className="absolute inset-x-0 bottom-0 bg-background/90 px-2 py-1 text-center text-xs font-semibold text-foreground">SYNTHETIC SAMPLE · Not actual inventory</span>
    </> : <><Car className="size-10" /><span className="mt-2 text-sm">Photo unavailable</span><span className="mt-1 text-xs">{vehicle.make} {vehicle.model} · DEMO fixture</span></>}
    <span className="absolute left-2 top-2 bg-warning px-2 py-1 text-xs font-bold text-warning-foreground">DEMO</span>
  </div>;
}