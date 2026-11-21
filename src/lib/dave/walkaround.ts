import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import type { SpecSheet } from './vehicle-specs';
import type { ShoppingVehicle } from './shopping';
import { updateNeeds, emptyNeeds, vehicleFit, matchesBody } from './needs';
import { listedMoney, vehicleGuidance } from './vehicle-guidance';

// Academy source: 0a7c8b0e, academy-sales.ts stages 1–7; academy-appraisal.ts/appraisal-walkaround.ts.
// Seven showroom stops are our presentation, NOT Academy's separate 15-stop trade-in inspection.
export type WalkaroundTurn = {role:string;body:string};
export type WalkaroundState = {step:number;paused:boolean};
export const WALKAROUND_STOPS = [
  {en:'Your plans',es:'Sus planes'}, {en:'Exterior & bed',es:'Exterior y caja'},
  {en:'Cabin',es:'Cabina'}, {en:'Technology',es:'Tecnología'}, {en:'Safety',es:'Seguridad'},
  {en:'Powertrain & towing',es:'Motor y remolque'}, {en:'Condition',es:'Condición'},
  {en:'Next step',es:'Siguiente paso'},
] as const;
export function walkaroundCommand(step:number,lang:'en'|'es') {return lang==='es'?`Recorrido paso ${step}`:`Walkaround stop ${step}`;}
export function readWalkaround(messages:readonly WalkaroundTurn[]):WalkaroundState|null {
  for(const m of [...messages].reverse()) {
    if(m.role==='customer' && (/^\[Vehicle selection:/.test(m.body)||declinesDiscovery(m.body))) return null;
    if(m.role!=='dave') continue;
    if(/^(?:Walkaround ended|Recorrido terminado)/.test(m.body)) return null;
    const step=m.body.match(/^(?:Walkaround|Recorrido) ([0-7])\/7/);
    if(step?.[1]) return {step:Number(step[1]),paused:/\n\n(?:Not a confirmed match|No es una coincidencia confirmada)/.test(m.body)};
  }
  return null;
}
export function walkaroundCoverage(messages:readonly WalkaroundTurn[]) {
  const visited=new Set<number>();
  for(const m of messages) {
    if(m.role==='customer'&&/^\[Vehicle selection:/.test(m.body))visited.clear();
    if(m.role!=='dave')continue;
    if(/^(?:Walkaround ended|Recorrido terminado)/.test(m.body))visited.clear();
    const match=m.body.match(/^(?:Walkaround|Recorrido) ([1-7])\/7/);if(match?.[1])visited.add(Number(match[1]));
  }
  return [...visited];
}
const start=/walk me around|(?:start|begin|restart|complete|guided|full|resume) (?:the |a |this )?(?:vehicle )?walkaround|show me around (?:this|the) (?:car|truck|vehicle)|(?:iniciar|empezar|reiniciar|comenzar|continuar) (?:el |un )?recorrido|recorrido guiado/i;
const end=/^(?:stop|end|finish|cancel) (?:the )?walkaround|^(?:terminar|finalizar|cancelar) (?:el )?recorrido/i;
function declinesDiscovery(body:string) {
  return /(?:not worried|not concerned|don'?t (?:want|need) (?:to discuss|discovery|a tour|a walkaround)|skip (?:discovery|the questions)|no me preocupa|no quiero (?:un recorrido|hablar de eso))/i.test(body);
}
/** Explicit factual questions interrupt, rather than become answers to, Academy discovery. */
export function directVehicleQuestion(body:string) {
  return /\b(?:what|how|does|do|is|are|can|tell me|just tell|cuánto|qué|tiene|dígame)\b|[?¿]/i.test(body)
    && /tow(?:s|ing|ed)?|trailering|payload|engine|horsepower|transmission|seats?|bed|cab|camera|carplay|bluetooth|airbags?|safety|price|mileage|condition|history|damage|remol(?:c|q)|motor|asientos|precio|kilometraje|seguridad|historial/i.test(body);
}
export function isWalkaroundTurn(messages:readonly WalkaroundTurn[]) {
  const last=[...messages].reverse().find(m=>m.role==='customer')?.body ?? '';
  if(directVehicleQuestion(last)||declinesDiscovery(last))return false;
  return start.test(last)||/^(?:Walkaround stop|Recorrido paso) [0-7]/i.test(last)||!!readWalkaround(messages);
}
function profile(messages:readonly WalkaroundTurn[]) {
  const customer=messages.filter(m=>m.role==='customer');
  const text=customer.map(m=>m.body).join(' ');
  let needs={...emptyNeeds},previous='',loaded=false,payload:string|null=null;
  for(const m of messages) {
    if(m.role!=='customer'){previous=m.body.split('\n\n').at(-1)??m.body;continue;}
    const safe=m.body.replace(/\$\s*[\d,.]+/g,'');
    const oldWeight=needs.towLbs;
    needs=updateNeeds(safe,needs);
    const weight=safe.match(/(?:^|\b)(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:lbs?|pounds?|libras)?\b/i);
    const number=weight?.[1]?Number(weight[1].replaceAll(',',''))*(weight[2]?1000:1):null;
    const weightAnswer=/fully loaded weight|peso total cargado/i.test(previous)&&/trailer|remolque/i.test(previous)&&!/[\$]|\b(?:miles|km|kilometers)\b/i.test(m.body);
    if(weightAnswer&&number!==null&&number>=500&&number<=40000)needs.towLbs=number;
    if(needs.towLbs!==oldWeight||weightAnswer||(/tow(?:ing)?|remol(?:c|q)/i.test(safe)&&number!==null))loaded=/fully loaded|loaded weight|peso cargado|total cargado/i.test(safe)&&!/not loaded|dry weight|peso seco/i.test(safe);
    const cargo=safe.match(/(?:carry|cargo|payload|carga)\D{0,25}(\d[\d,]*)\s*(?:lb|lbs|pounds|libras)/i)?.[1];
    if(cargo)payload=cargo;
    else if(/weight.*passengers.*cargo.*hitch|peso.*pasajeros.*carga/i.test(previous)&&number!==null&&!m.body.includes('$'))payload=number.toLocaleString('en-US');
    if(/how many people.*including the driver|cuántas personas.*conductor/i.test(previous)&&/^\s*\d{1,2}\b/.test(safe)&&number!==null&&number>=1&&number<=50)needs.minSeats=number;
    previous='';
  }
  return {needs,family:/\b(family|kids|children|stroller|familia|niños)\b/i.test(text),work:/\b(work|tools|equipment|trabajo|herramientas)\b/i.test(text),loaded,payload};
}
function affirmative(text:string) {return !/\b(optional|not equipped|not available|unknown|unverified|without|no |not |opcional|no equipado)\b/i.test(text);}
export function walkaroundEquipment(v:PublicVehicleView,sheet:SpecSheet|null) {
  const listed=v.options.filter(affirmative);
  const vin=Object.entries(sheet?.verified??{}).filter(([,value])=>affirmative(value));
  return {listed,vin};
}
function listedFeatures(listed:string[],pattern:RegExp,es:boolean,benefit:string) {
  const chosen=listed.filter(x=>pattern.test(x)).slice(0,2);
  return chosen.length ? `${es?'El concesionario lista':'Dealer-listed'}: ${chosen.join('; ')}. ${benefit}`
    : es?'Ese equipamiento no está confirmado en este registro. No lo asumiré por la versión.':'That equipment is not confirmed in this record; I won’t assume it from the trim.';
}
function stateForTurn(messages:readonly WalkaroundTurn[]):number|null {
  const last=[...messages].reverse().find(m=>m.role==='customer')?.body.trim()??'';
  if(directVehicleQuestion(last)||declinesDiscovery(last))return null;
  const state=readWalkaround(messages);
  if(end.test(last))return state?-1:null;
  if(start.test(last))return /resume|continuar/i.test(last)&&state?state.step:0;
  const choice=last.match(/^(?:Walkaround stop|Recorrido paso) ([0-7])\b/i);
  if(choice?.[1])return Number(choice[1]);
  if(!state)return null;
  if(/^(?:next|continue|skip|siguiente|continuar|seguir|omitir)(?:\b|$)/i.test(last))return Math.min(7,state.step+1);
  if(/^(?:back|previous|atrás|anterior)(?:\b|$)/i.test(last))return Math.max(0,state.step-1);
  const latestDave=[...messages].reverse().find(m=>m.role==='dave')?.body??'';
  const lastQuestion=latestDave.split('\n\n').at(-1)??'';
  if(state.step===5&&/^\s*\d[\d,]*(?:\.\d+)?\s*$/.test(last)&&/weight|peso/i.test(lastQuestion))return 5;
  if(state.step===2&&/^\s*\d{1,2}\b/.test(last)&&/how many people|cuántas personas/i.test(lastQuestion))return 2;
  // Questions outside the tour keep their normal OTD, person/consent and grounded chat paths.
  if(/\bOTD\b|out.the.door|precio (?:total|final)|test drive|appointment|human|salesperson|person|talk.*team|contact|cita|prueba de manejo|hablar.*equipo|vendedor|source|fuente/i.test(last))return null;
  if(state.step===0)return discoveryPhase(latestDave)==='budget'?1:0;
  if(/^(?:yes|sure|yeah|okay|ok|sí|si)\b/i.test(last)&&/^(?:Walkaround|Recorrido) [0-7]\/7/.test(latestDave))return Math.min(7,state.step+1);
  if(/safety|airbags?|seguridad|blind spot|camera|cámara/i.test(last))return 4;
  if(/carplay|android auto|bluetooth|navigation|technology|tecnología/i.test(last))return 3;
  if(/seats?|cabin|interior|cabina|asientos/i.test(last))return 2;
  if(/condition|damage|history|accident|tires?|service history|condición|daño|historial/i.test(last))return 6;
  if(/tow(?:ing)?|payload|axle|engine|remol(?:c|q)|carga|motor|loaded|\b\d[\d,]*\s*(?:lb|lbs|pounds|libras)/i.test(last))return 5;
  if(/bed|exterior|liner|color|caja/i.test(last))return 1;
  return null;
}
type DiscoveryPhase = 'plans'|'example'|'confirm'|'budget';
function discoveryPhase(reply:string):DiscoveryPhase {
  const heading=reply.split('\n')[0]??'';
  if(/ · (?:Example|Ejemplo)$/.test(heading))return 'example';
  if(/ · (?:Confirm|Confirmar)$/.test(heading))return 'confirm';
  if(/ · (?:Budget|Presupuesto)$/.test(heading))return 'budget';
  return 'plans';
}
function nextDiscoveryPhase(messages:readonly WalkaroundTurn[]):DiscoveryPhase {
  const last=[...messages].reverse().find(m=>m.role==='customer')?.body.trim()??'';
  const state=readWalkaround(messages);
  const previous=discoveryPhase([...messages].reverse().find(m=>m.role==='dave')?.body??'');
  if(start.test(last))return /resume|continuar/i.test(last)&&state?.step===0?previous:'plans';
  if(/^(?:Walkaround stop|Recorrido paso) 0\b/i.test(last)||state?.step!==0)return 'plans';
  if(previous==='plans')return 'example';
  if(previous==='example')return 'confirm';
  return /^(?:yes|sure|yeah|okay|ok|sí|si)\b/i.test(last)&&!/\b(?:but|except|actually|pero|excepto)\b/i.test(last)?'budget':'confirm';
}
export function walkaroundReply(messages:readonly WalkaroundTurn[],v:PublicVehicleView,sheet:SpecSheet|null,inventory:readonly ShoppingVehicle[],lookupOk:boolean,language:'en'|'es'='en'):string|null {
  if(!v.available)return null;
  const step=stateForTurn(messages);if(step===null)return null;
  const es=language==='es';
  if(step<0)return es?'Recorrido terminado. Podemos seguir con sus preguntas sobre este vehículo; no se ha enviado ninguna solicitud.':'Walkaround ended. We can keep discussing this vehicle; no request has been sent.';
  const stage=WALKAROUND_STOPS[step];if(!stage)return null;
  const discovery=step===0?nextDiscoveryPhase(messages):'plans';
  const phaseLabel={plans:'',example:es?'Ejemplo':'Example',confirm:es?'Confirmar':'Confirm',budget:es?'Presupuesto':'Budget'}[discovery];
  const heading=`${es?'Recorrido':'Walkaround'} ${step}/7 — ${stage[language]}${phaseLabel?` · ${phaseLabel}`:''}`;
  const title=[v.title,v.trim].filter(Boolean).join(' ');
  const identity=`${title} · ${es?'Stock':'Stock'} ${v.stock??(es?'no disponible':'not provided')}`;
  const p=profile(messages),{listed,vin}=walkaroundEquipment(v,sheet);
  const verified=(key:string)=>vin.find(([k])=>k===key)?.[1]??null;
  const seats=verified('seats');
  const seatCount=seats&&/^\d+$/.test(seats)?Number(seats):null;
  const fit=vehicleFit({title:v.title,body:verified('body'),seats:seatCount},p.needs);
  if(fit==='mismatch') {
    const candidates=lookupOk?inventory.filter(c=>vehicleFit(c,p.needs)!=='mismatch'&&(!p.needs.minSeats||(c.seats!==null&&c.seats>=p.needs.minSeats))).slice(0,2):[];
    const choices=candidates.map(c=>`${c.title} (${es?'stock':'stock'} ${c.stock??'—'}${c.price==null?'':`, ${listedMoney(c.price)}`})`).join('; ');
    return [heading,es?'No es una coincidencia confirmada con lo que necesita; no seguiré recomendándole el vehículo escaneado.':'Not a confirmed match for your stated needs; I won’t keep pitching the scanned vehicle.',identity,
      lookupOk?(choices?(es?`Opciones en los resultados de este concesionario: ${choices}.`:`Options in this dealership’s filtered inventory: ${choices}.`):(es?'No veo una coincidencia en estos resultados filtrados.':'I don’t see a match in these filtered results.')):(es?'No pude comprobar el inventario ahora; no afirmaré que haya alternativas disponibles.':'I couldn’t check inventory now, so I won’t claim alternatives are available.'),
      p.needs.towLbs||p.needs.minSeats?(es?'Los datos de remolque o asientos que falten deben confirmarse en cada unidad.':'Missing towing or seating data must be confirmed for each candidate.'):'',
      es?'¿Qué requisito quiere comparar primero?':'Which requirement would you like to compare first?'].filter(Boolean).join('\n\n');
  }
  let content='',question='';
  if(step===0) {
    content=es?'Partiremos de esta unidad, conectando equipamiento documentado con lo que necesita. Las fotos aprobadas son imágenes del anuncio, no una inspección.':'Let’s start with this exact unit and connect documented equipment to your needs. Approved listing photos are not an inspection.';
    question=es?'¿Cómo lo usará: transporte diario, familia, trabajo o remolque?':'How will you use it: daily driving, family, work or towing?';
    if(discovery==='example') {
      content=es?'Gracias. Quiero entender su uso real antes de mostrarle equipamiento.':'Thank you. I want to understand your actual use before showing equipment.';
      question=es?'¿Puede darme un ejemplo de lo que le resulta difícil con su vehículo actual?':'Can you give me an example of what is difficult with your current vehicle?';
    } else if(discovery==='confirm') {
      content=es?'Sus necesidades y prioridades deben guiar la presentación; no asumiré que el equipamiento de esta versión las resuelve. Si entendí mal, puede corregirme.':'Your stated needs and priorities should guide the presentation; I won’t assume this trim solves them. Please correct me if I misunderstood.';
      question=es?'¿La situación que describió es la prioridad principal que quiere resolver con este vehículo?':'Is the situation you described the main priority you want this vehicle to address?';
    } else if(discovery==='budget') {
      content=es?'Gracias por confirmar. El precio de compra es distinto de una mensualidad; impuestos, cargos y términos de financiamiento requieren verificarse. No necesita compartir información crediticia.':'Thank you for confirming. Purchase price is different from a monthly payment; taxes, fees and financing terms need verification. No credit information is needed.';
      question=es?'¿Qué rango de precio de compra quiere considerar, o prefiere omitirlo?':'What purchase-price range would you like to consider, or would you prefer to skip it?';
    }
  } else if(step===1) {
    const truck=matchesBody('truck',{title:v.title,body:verified('body')});
    content=[v.color?(es?`Color exterior publicado: ${v.color}.`:`Listed exterior color: ${v.color}.`):(es?'Color exterior no confirmado.':'Exterior color is not confirmed.'),listedFeatures(listed,/bed.?liner|tonneau|running boards?|roof rack|cargo|caja|estribos/i,es,p.work?(es?'Para sus herramientas, esto puede facilitar proteger y organizar la carga; los límites de carga siguen sin confirmar.':'For your tools, these features can help protect or organize cargo; load limits still need confirmation.'):(es?'Estas funciones pueden facilitar el acceso o la organización de la carga.':'These features can help with access or organizing cargo.')),truck?(es?'La longitud de caja, puntos de amarre y límites de carga deben medirse o documentarse en esta unidad.':'Bed length, tie-down details and load limits must be measured or documented on this unit.'):''].filter(Boolean).join(' ');
    question=p.work?(es?'¿Qué herramientas o carga necesita acomodar?':'What tools or cargo need to fit?'):(es?'¿Qué suele llevar en el vehículo?':'What do you usually carry in the vehicle?');
    content+=' '+(es?'Podemos recorrerlo en orden: frente y luces → rueda delantera izquierda → costado izquierdo y cristales → rueda trasera izquierda → parte trasera y espacio de carga → rueda trasera derecha → costado derecho y cristales → rueda delantera derecha. Izquierda y derecha son las del vehículo mirando hacia adelante. Esto organiza la presentación, no una inspección. Las fotos sin etiquetas no identifican posiciones ni prueban el estado de los cuatro neumáticos.':'We can follow an organized route: front and lights → left-front wheel → left side and glass → left-rear wheel → rear and cargo area → right-rear wheel → right side and glass → right-front wheel. Left and right are the vehicle’s sides facing forward. This is a presentation route, not an inspection. Untagged photos do not identify positions or establish the condition of all four tires.');
    if(listed.some(x=>/bed.?liner|tonneau|running boards?|roof rack|cargo|caja|estribos/i.test(x)))question=es?'¿Ese equipamiento documentado ayudaría con lo que necesita transportar?':'Would that documented equipment help with what you need to carry?';
  } else if(step===2) {
    content=[v.interior?(es?`Interior publicado: ${v.interior}.`:`Listed interior: ${v.interior}.`):'',seatCount?(es?`El registro VIN indica ${seatCount} asientos; el conductor ocupa uno.`:`The VIN record lists ${seatCount} seats; the driver occupies one.`):(es?'El número de asientos no está confirmado.':'The seat count is not confirmed.'),listedFeatures(listed,/heated seats|leather|power seats|third row|ventilated seats|asientos/i,es,p.family?(es?'Para su familia, pruebe sillas infantiles, espacio de acceso y pasajeros en esta unidad; no garantizaré tres sillas juntas.':'For your family, check child seats, access and passenger space on this unit; I won’t guarantee three child seats across.'):(es?'La comodidad de uso diario se puede comparar sentado en esta unidad.':'Daily comfort is something you can compare while seated in this unit.'))].filter(Boolean).join(' ');
    question=p.needs.minSeats?(es?'¿Qué espacio o acceso necesita cada pasajero?':'What space or access does each passenger need?'):(es?'¿Cuántas personas viajarán, incluido el conductor?':'How many people will ride, including the driver?');
  } else if(step===3) {
    content=listedFeatures(listed,/carplay|android auto|bluetooth|navigation|audio|usb|wireless charging/i,es,p.work?(es?'Para sus trayectos de trabajo, una conexión compatible puede facilitar llamadas o indicaciones; configúrela estando estacionado.':'On work trips, a compatible connection can help with calls or directions; set it up while parked.'):(es?'Una conexión compatible puede facilitar indicaciones y música; confirme compatibilidad con su teléfono, estacionado.':'A compatible connection can help with directions and music; check your phone’s compatibility while parked.'));
    question=es?'¿Qué teléfono o función utiliza más?':'Which phone or function do you use most?';
    if(listed.some(x=>/carplay|android auto|bluetooth|navigation|audio|usb|wireless charging/i.test(x)))question=es?'¿Esa función documentada le sería útil en sus trayectos habituales?':'Would that documented function help on your usual trips?';
  } else if(step===4) {
    const safety=vin.filter(([k,value])=>/airbags|backup camera|ABS|stability control|blind spot|lane keeping|emergency braking/.test(k)&&value!=='Not Applicable').map(([k,value])=>`${k}: ${value}`).slice(0,3);
    content=[listedFeatures(listed,/camera|blind spot|lane|collision|braking|airbag|parking sensors/i,es,p.needs.towItem?(es?'Una cámara o monitor documentado puede ayudar al maniobrar, pero no confirma compatibilidad con un remolque ni sustituye mirar alrededor.':'A documented camera or monitor can help with maneuvering, but it does not establish trailer compatibility or replace looking around.'):(es?'La asistencia documentada puede ayudar a estar atento, no garantizar evitar accidentes.':'Documented assistance can support awareness, not guarantee accident avoidance.')),safety.length?(es?`Datos VIN: ${safety.join('; ')}.`:`VIN-record facts: ${safety.join('; ')}.`):'',es?'No asumiré equipamiento opcional como instalado ni un número de airbags.':'Optional equipment is not treated as installed; no airbag count is assumed.'].filter(Boolean).join(' ');
    question=es?'¿Qué situación de conducción le preocupa más?':'Which driving situation matters most to you?';
    if(listed.some(x=>/camera|blind spot|lane|collision|braking|airbag|parking sensors/i.test(x))||safety.length)question=es?'¿Esa asistencia documentada ayudaría en las situaciones que más le importan?':'Would that documented assistance help in the situations that matter most to you?';
  } else if(step===5) {
    const engine=[...v.specs.filter(affirmative),...vin.filter(([k])=>/engine code|displacement liters|drivetrain|transmission/.test(k)).map(([k,value])=>`${k}: ${value}`)].slice(0,6);
    content=engine.length?(es?`Datos de esta unidad: ${engine.join('; ')}.`:`This unit’s documented powertrain: ${engine.join('; ')}.`):(es?'Motor y transmisión no confirmados en este registro.':'Engine and transmission are not confirmed in this record.');
    if(p.needs.towItem||p.needs.towLbs) {
      content+=' '+(es?`Usted mencionó ${p.needs.towItem??'remolque'}${p.needs.towLbs?` de ${p.needs.towLbs.toLocaleString('en-US')} lb`:''}.`:`You mentioned ${p.needs.towItem??'towing'}${p.needs.towLbs?` at ${p.needs.towLbs.toLocaleString('en-US')} lb`:''}.`);
      content+=' '+(vehicleGuidance([...messages,{role:'customer',body:es?'capacidad de remolque':'towing capacity'}],v,sheet,language)??'');
      question=!p.needs.towLbs?(es?'¿Cuál es el peso total cargado del remolque?':'What is the trailer’s fully loaded weight?'):!p.loaded?(es?'¿Ese peso incluye agua, equipo y toda la carga del remolque?':'Does that weight include water, gear and all trailer cargo?'):(es?'¿Qué peso añadirán pasajeros, carga y carga de enganche?':'What weight will passengers, cargo and hitch load add?');
    } else question=es?'¿Remolcará algo o transportará carga pesada?':'Will you tow anything or carry heavy cargo?';
    content+=' '+(es?`La carga útil incluye pasajeros, carga y peso de enganche${p.payload?`; usted indicó ${p.payload} lb de carga`:''}. Necesitamos la etiqueta de carga y la configuración real de eje, caja y paquete para verificar límites; no se calculan por versión.`:`Payload includes passengers, cargo and hitch load${p.payload?`; you stated ${p.payload} lb of cargo`:''}. Load labels and actual axle, bed and package configuration are needed to verify limits; trim alone does not establish them.`);
    content+=' '+(es?'El peso de lengua o perno carga el enganche; GCWR es el límite combinado de vehículo y remolque. Enganche y controlador de frenos también requieren comprobarse con un técnico.':'Tongue or pin weight loads the hitch; GCWR is the combined vehicle-and-trailer limit. Hitch and brake-controller setup also need a qualified check.');
    // Keep one actionable question rather than asking the towing helper's label question as well.
    content=content.replace(/Can you share the conventional trailer weight rating on the driver-door trailering label\?|¿Puede compartir la capacidad de remolque convencional de la etiqueta de remolque en la puerta del conductor\?/g,'');
  } else if(step===6) {
    content=[v.condition?(es?`Clasificación del anuncio: ${v.condition}.`:`Listing classification: ${v.condition}.`):'',v.mileage==null?(es?'Kilometraje no publicado.':'Mileage is not published.'):(es?`Kilometraje publicado: ${v.mileage.toLocaleString('en-US')} mi.`:`Listed mileage: ${v.mileage.toLocaleString('en-US')} mi.`),es?'No tengo una inspección o historial verificado en este chat. Las fotos no prueban ausencia de daños, vida de neumáticos/frenos ni historial de servicio. Esas comprobaciones requieren registros o inspección profesional; no se suba ni se coloque bajo el vehículo.':'There is no verified inspection or history report in this chat. Listing photos do not prove damage-free condition, tire/brake life or service history. Those checks need records or a professional inspection; do not climb on or get under the vehicle.'].filter(Boolean).join(' ');
    question=es?'¿Qué condición o registro quiere confirmar antes de decidir?':'Which condition concern or record would you want confirmed before deciding?';
  } else {
    const covered=walkaroundCoverage(messages);
    const complete=[1,2,3,4,5,6].every(n=>covered.includes(n));
    content=complete?(es?'Hemos cubierto exterior, cabina, tecnología, seguridad, motor/remolque y condición, distinguiendo lo documentado de lo pendiente.':'We’ve covered exterior, cabin, technology, safety, powertrain/towing and condition, separating documented facts from open checks.'):(es?'Antes de decidir, revise los puntos pendientes de equipamiento, adecuación y condición de esta unidad.':'Before deciding, review the open equipment, fit and condition checks for this unit.');
    content+=' '+(es?'Puede comparar otra unidad aquí o pedir una prueba segura con el equipo. Compartir contacto y solicitar una visita sigue siendo opcional; no se ha enviado ni reservado nada.':'You can compare another unit here or request a safe test drive with the team. Sharing contact and requesting a visit are optional; nothing has been sent or booked.');
    content+='\n\n'+(es?'Una prueba debe evaluar su uso real — visibilidad, comodidad, estacionamiento o espacio — con autorización del concesionario, verificación de licencia/seguro y una ruta segura. Ajuste asiento y espejos y aprenda los controles estacionado. Después, comente qué funcionó y qué preocupación sigue pendiente; no tiene que decidir hoy.':'A purposeful drive should evaluate your real use — visibility, comfort, parking or space — with dealership authorization, license/insurance checks and a safe route. Adjust the seat and mirrors and learn controls while parked. Afterwards, discuss what worked and what concern remains; you do not have to decide today.');
    content+='\n\n'+(es?'Antes de acordar una compra, el equipo debe revisar por escrito precio, impuestos, cargos, productos opcionales y, si corresponde, intercambio, saldo y financiamiento sujeto a aprobación. Para entrega, confirme que documentación y promesas escritas coincidan, y revise llaves, controles, mantenimiento y cobertura documentada. El seguimiento requiere su consentimiento sobre método y horario; no se activa por este recorrido.':'Before agreeing to a purchase, the team must review written price, taxes, fees, optional products and, if applicable, trade, payoff and financing subject to approval. At delivery, confirm paperwork and written promises match, then review keys, controls, maintenance and documented coverage. Follow-up requires your consent to method and timing; this tour does not activate it.');
    question=es?'¿Prefiere comparar opciones o confirmar los puntos pendientes en persona?':'Would you prefer to compare options or check the open points in person?';
  }
  return [heading,identity,content,question].join('\n\n');
}