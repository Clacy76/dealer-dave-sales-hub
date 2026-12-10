import { calculatePencil } from '@/lib/deals/math';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import type { SpecSheet } from './vehicle-specs';

export const TEXAS_TAX_SOURCE = 'https://comptroller.texas.gov/taxes/motor-vehicle/sales-use.php';
export const CHEVROLET_TRAILERING_SOURCE = 'https://www.chevrolet.com/ownercenter/content/dam/gmownercenter/gmna/dynamic/manuals/2019/Chevrolet/silverado-1500/2019-chevrolet-silverado-1500-owners-manual.pdf';
// Manufacturer-authored chart, archived by a third party; not an official-hosted guide or VIN build record.
export const CHEVROLET_CHART_SOURCE = 'https://fifthwheelst.com/documents/silverado/2019-chevrolet-trailering-guide.pdf';
export const listedMoney = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
type Turn = { role: string; body: string };
const stateNames = new RegExp('\\b(?:' + ['Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut','Delaware','District of Columbia','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Jersey','New Mexico','New York','North Carolina','North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia','Wisconsin','Wyoming','Canada','Mexico'].join('|') + ')\\b', 'gi');
const stateCodes = /\b(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/g;
function statedTexas(customers: readonly Turn[]) {
  for (const {body} of [...customers].reverse()) {
    const states = [...body.matchAll(stateNames), ...body.matchAll(stateCodes)].sort((a,b)=>(a.index ?? 0)-(b.index ?? 0));
    const state = states.at(-1);
    if (state) return /^(?:Texas|TX)$/i.test(state[0]) && !/(?:not|outside|no|fuera de)\s*$/i.test(body.slice(0,state.index));
  }
  return false;
}
export function guidanceKind(messages: readonly Turn[]) {
  const last = [...messages].reverse().find(m => m.role === 'customer')?.body ?? '';
  if (/\b(tow(?:s|ing|ed)?|trailering|remol(?:c|q)\w*)\b/i.test(last)) return 'towing';
  if (/out[ -]?(?:the[ -]?)?door|\bOTD\b|total (?:price|cost)|precio (?:total|final)/i.test(last)) return 'otd';
  if (/\b(?:price|pricing|cost|precio|cuesta)\b|\bhow much\b/i.test(last) && !/\b(?:monthly|payment|payments|per month|down|financ\w*|APR|rate|trade|warranty|protection|fee|fees|tax|taxes|mensual\w*|pago\w*|enganche|tasa|garantía|impuesto\w*)\b/i.test(last)) return 'price';
  const previous = [...messages].reverse().find(m => m.role === 'dave')?.body ?? '';
  if (/driver-door trailering label|etiqueta de remolque/i.test(previous) && /\b(?:axle|package|cab|bed|label|3\.23|3\.42|NHT|don't know|do not know|not sure|eje|paquete|cabina|caja|no sé)\b/i.test(last)) return 'towing';
  if (/registration ZIP|ZIP de registro|price-plus-tax subtotal|subtotal de precio/i.test(previous) && /\b\d{5}\b|\b(Texas|TX|state|California|Florida)\b/i.test(last)) return 'otd';
  return null;
}
/** Price-plus-tax only: fee defaults are not evidence of approved public fees or a complete OTD quote. */
export function texasPriceSubtotal(price: number) {
  if (!Number.isFinite(price) || price <= 0) throw new Error('Public retail price required');
  return calculatePencil({dealType:'cash',sellingPrice:price,accessories:0,docFee:0,titleRegFee:0,otherFees:0,docFeeTaxable:false,taxRatePct:6.25,tradeReducesTax:true,rebate:0,rebateReducesTax:false,cashDown:0,trades:[],termMonths:1,aprPct:0});
}
export function retailPriceReply(messages: readonly Turn[], vehicle: { title: string; price: number | null; available?: boolean; trim?: string | null } | null, language: 'en' | 'es' = 'en'): string | null {
  if (!vehicle || guidanceKind(messages) !== 'price') return null;
  const es = language === 'es';
    const title = [vehicle.title, vehicle.trim].filter(Boolean).join(' ');
    if (vehicle.available === false || vehicle.price == null || !Number.isFinite(vehicle.price) || vehicle.price <= 0) return es
      ? `No hay un precio de venta publicado disponible para este ${title}. No usaré el precio de otra unidad ni inventaré uno.`
      : `There is no approved listed retail price available for this ${title}. I won’t use another vehicle’s price or invent one.`;
    return es ? `El precio publicado de este ${title} es ${listedMoney(vehicle.price)}, antes de impuestos y cargos. Es el precio de esta unidad, no una cotización final ni una mensualidad.`
      : `The listed price of this ${title} is ${listedMoney(vehicle.price)}, before tax and fees. That is this vehicle’s retail price, not a final out-the-door quote or monthly payment.`;
}
export function vehicleGuidance(messages: readonly Turn[], vehicle: PublicVehicleView, sheet: SpecSheet | null, language: 'en' | 'es' = 'en'): string | null {
  const kind = guidanceKind(messages); if (!kind) return null;
  const es = language === 'es';
  if (kind === 'price') return retailPriceReply(messages, vehicle, language);
  if (kind === 'towing') {
    const known = [sheet?.verified['displacement liters'] ? `${sheet.verified['displacement liters']}L` : vehicle.specs.find(s => /\b\d\.\dL/i.test(s)), sheet?.verified['engine code'], sheet?.verified['drivetrain']].filter(Boolean).join(', ');
    const silverado = /^2019 Chevrolet Silverado 1500$/i.test(vehicle.title);
    const chart = silverado ? es
      ? ' Como referencia condicional, la tabla Chevrolet 2019 (copia archivada por un tercero) para 5.3L, ocho velocidades, Crew Cab 4x4 indica 9,600 lb con eje 3.23; con eje 3.42 y Max Trailering, 11,400 lb con caja corta o 11,300 lb con caja estándar. No confirma este VIN.'
      : ' As a conditional reference, Chevrolet’s 2019 chart (third-party archived copy) for the 5.3L/eight-speed Crew Cab 4x4 lists 9,600 lb with a 3.23 axle; with a 3.42 axle AND Max Trailering, 11,400 lb short box or 11,300 lb standard box. Those configurations are not confirmed on this VIN.' : '';
    const last = [...messages].reverse().find(m=>m.role==='customer')?.body ?? '';
    const labelUnavailable = /don't know|do not know|not sure|don't have|cannot|can't|no sé|no tengo/i.test(last);
    const nextQuestion = labelUnavailable
      ? es ? ' Sin esa etiqueta, estos datos siguen siendo condicionales. ¿Cuál es el peso total cargado del remolque que está considerando?' : ' Without that label, these figures remain conditional. What is the fully loaded weight of the trailer you are considering?'
      : es ? ' ¿Puede compartir la capacidad de remolque convencional de la etiqueta de remolque en la puerta del conductor?' : ' Can you share the conventional trailer weight rating on the driver-door trailering label?';
    return es
      ? `${known ? `Para este VIN tengo ${known}. ` : ''}La capacidad exacta depende de cabina, caja, eje y paquete de remolque; un máximo del modelo no es la capacidad de este camión.${chart} El manual del propietario de Chevrolet requiere revisar la etiqueta de remolque y los límites de peso; pasajeros y carga reducen la capacidad.${nextQuestion}`
      : `${known ? `For this VIN I have ${known}. ` : ''}The exact rating still depends on cab, bed, axle ratio and fitted trailering package; a published model maximum is not this truck's rating.${chart} Chevrolet's owner's manual requires checking the trailering label and weight limits; passengers and cargo reduce capacity.${nextQuestion}`;
  }
  if (vehicle.price == null || !vehicle.available) return es ? 'No hay un precio de venta público disponible para calcular un estimado.' : 'There is no available public retail price to calculate an estimate.';
  const price = listedMoney(vehicle.price);
  const customers = messages.filter(m => m.role === 'customer');
  const zip = [...customers].reverse().map(m => m.body.replace(/\$\s*[\d,.]+/g,''))
    .find(body => /\b(?:ZIP|postal|Texas|TX|register|registration|registro)\b/i.test(body) || /^\s*\d{5}(?:-\d{4})?\s*$/.test(body))?.match(/\b\d{5}(?:-\d{4})?\b/)?.[0];
  // Never infer a tax jurisdiction from the dealership, a ZIP prefix or an assistant suggestion.
  const current = customers.at(-1)?.body ?? '';
  const texas = statedTexas(customers);
  if (!zip || !texas) {
    if (zip && !texas && !/out[ -]?(?:the[ -]?)?door|\bOTD\b/i.test(current)) return es
      ? `Precio publicado: ${price}. Subtotal de precio: ${price}, antes de impuestos y cargos. No asumiré el estado por el ZIP de registro. ¿En qué estado registrará el vehículo?`
      : `Listed price: ${price}. Price-only subtotal: ${price}, before tax and fees. I won't infer the state from your registration ZIP. Which state will you register the vehicle in?`;
    return es ? `El precio publicado es ${price}. ¿Cuál es su ZIP de registro y estado? Puedo calcular un subtotal con supuestos claros; faltan los cargos confirmados del concesionario y de registro.`
      : `The listed price is ${price}. What is your registration ZIP and state? I can calculate a subtotal with clear assumptions; confirmed dealer and registration fees are still missing.`;
  }
  const result = texasPriceSubtotal(vehicle.price);
  return es
    ? `Estimado para registro en Texas, ZIP ${zip}: precio ${price}; impuesto vehicular estatal de 6.25% ${listedMoney(result.salesTax)}; subtotal de precio e impuesto ${listedMoney(result.totalPrice)}. Supuestos: sin intercambio, descuentos, exenciones ni productos adicionales. Faltan título, registro, cargos locales y cualquier cargo documentado del concesionario; no se consideran cero. Fuente: Texas Comptroller, Motor Vehicle Sales Tax. No es precio final ni cotización vinculante.`
    : `Texas registration estimate, ZIP ${zip}: listed price ${price}; state motor vehicle tax at 6.25% ${listedMoney(result.salesTax)}; price-plus-tax subtotal ${listedMoney(result.totalPrice)}. Assumptions: no trade-in, discounts, exemptions or optional products. Title, registration, local charges and any documented dealer fees are missing, not assumed free. Source: Texas Comptroller, Motor Vehicle Sales Tax. This is not a complete out-the-door total or binding quote.`;
}