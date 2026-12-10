import { isDealerOwner } from "@/lib/team/roles";

export type DemoImage = "honda-accord" | "toyota-camry" | "ford-f150" | "chevrolet-equinox" | "hyundai-tucson" | "kia-telluride" | "mazda-cx5" | "subaru-outback" | "volkswagen-tiguan" | "nissan-rogue" | "jeep-grand-cherokee" | "concept" | "concept-suv" | "concept-pickup";
export type DemoVehicle = { id: string; vin: string; stock: string; year: number; make: string; model: string; trim: string; price: number; features: string[]; image: DemoImage | null };
export type DemoJourney = { vehicleId: string; consent: boolean; lead: boolean; handoff: "none" | "requested" | "claimed"; appointment: boolean; messages: { speaker: "Guest" | "Dave"; text: string }[] };
export type DemoState = { vehicles: DemoVehicle[]; journeys: DemoJourney[] };
export const demoKey = (userId: string, dealershipId: string) => `diq-browser-demo-v1:${userId}:${dealershipId}`;
export const canManageDemo = (roles: string[]) => isDealerOwner(roles);
export function demoVehicles(): DemoVehicle[] {
  const rows: [number,string,string,string,number][] = [
    [2021,"Honda","Accord","EX-L",24950],[2023,"Toyota","Camry","SE",27900],[2022,"Ford","F-150","XLT",36900],
    [2024,"Chevrolet","Equinox","LT",26500],[2023,"Hyundai","Tucson","SEL",25900],[2022,"Kia","Telluride","EX",32900],
    [2024,"Mazda","CX-5","Preferred",28900],[2023,"Subaru","Outback","Premium",29900],[2022,"Volkswagen","Tiguan","SE",23900],
    [2024,"Nissan","Rogue","SV",27900],[2023,"Jeep","Grand Cherokee","Limited",35900],[2026,"DealerIQ","Concept Coupe","Illustrative design",42000],
    [2026,"DealerIQ","Concept SUV","Illustrative design",38500],[2026,"DealerIQ","Concept Pickup","Illustrative design",45900],
  ];
  const images: DemoImage[] = ["honda-accord","toyota-camry","ford-f150","chevrolet-equinox","hyundai-tucson","kia-telluride","mazda-cx5","subaru-outback","volkswagen-tiguan","nissan-rogue","jeep-grand-cherokee","concept","concept-suv","concept-pickup"];
  return rows.map(([year,make,model,trim,price],i) => ({ id:`demo-${i+1}`, vin:`DEMO-NOT-A-VIN-${i+1}`, stock:`DEMO-${String(i+1).padStart(3,"0")}`,year,make,model,trim,price,features:i%2 ? ["Sample: rear camera","Sample: touchscreen"] : ["Sample: heated seats","Sample: driver assistance"], image:images[i]??null }));
}
export const demoQrUrl = (id: string) => `https://demo.invalid/dealeriq/vehicle/${encodeURIComponent(id)}?mode=DEMO`;
export function startJourney(vehicleId: string): DemoJourney {
  return { vehicleId, consent:false, lead:false, handoff:"none", appointment:false, messages:[] };
}
export function consentedDemoLead(j: DemoJourney): DemoJourney {
  if (!j.consent) throw new Error("Demo consent is required");
  return {...j,lead:true};
}
export function demoHandoff(j: DemoJourney, claim=false): DemoJourney {
  if (!j.lead) throw new Error("Create a consented demo lead first");
  return {...j,handoff:claim?"claimed":"requested"};
}
export function demoAppointment(j: DemoJourney): DemoJourney {
  if (!j.lead) throw new Error("Create a consented demo lead first");
  return {...j,appointment:true};
}
export function demoAnswer(vehicle: DemoVehicle, question: string): string {
  if (/finance|apr|credit|payment|guarantee/i.test(question)) return "DEMO: financing and credit submissions are unavailable. No approval or payment promise.";
  if (/price|cost/i.test(question)) return `DEMO sample price: $${vehicle.price.toLocaleString("en-US")}; not a real offer.`;
  if (/feature|option/i.test(question)) return `DEMO features: ${vehicle.features.join("; ")}. These are fixture values, not verified inventory.`;
  if (/vin|stock/i.test(question)) return `DEMO stock ${vehicle.stock}; ${vehicle.vin} is deliberately not a valid VIN.`;
  return `DEMO: ${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim}. This is simulated inventory; no real availability or booking is confirmed.`;
}/** Synthetic sample leads for the public trial; names are fictional and every message is simulated. */
export function seededJourneys(): DemoJourney[] {
  return [
    { vehicleId:"demo-3", consent:true, lead:true, handoff:"requested", appointment:false, messages:[{speaker:"Guest",text:"SAMPLE: Does this F-150 have a rear camera?"},{speaker:"Dave",text:"DEMO features: Sample: rear camera; Sample: touchscreen. These are fixture values, not verified inventory."},{speaker:"Guest",text:"SAMPLE: Can someone call me about it?"}] },
    { vehicleId:"demo-6", consent:true, lead:true, handoff:"claimed", appointment:true, messages:[{speaker:"Guest",text:"SAMPLE: What does the Telluride cost?"},{speaker:"Dave",text:"DEMO sample price: $32,900; not a real offer."}] },
  ];
}
export const TRIAL_TTL_MS = 24 * 60 * 60 * 1000;
export type TrialSession = { id: string; expires: number };
/** Returns the current browser trial, or a fresh one when missing or expired. */
export function trialSession(stored: TrialSession | null, now: number, newId: () => string): { session: TrialSession; expired: boolean } {
  if (stored && typeof stored.id === "string" && stored.expires > now) return { session: stored, expired: false };
  return { session: { id: newId(), expires: now + TRIAL_TTL_MS }, expired: !!stored };
}
