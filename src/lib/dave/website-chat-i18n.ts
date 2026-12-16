import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { initialPublicChatLanguage, PUBLIC_CHAT_LANGUAGE_KEY, type PublicChatLanguage } from './public-chat-language';

/** Website-chat EN/ES copy. Dealer, vehicle and assistant names are inserted unchanged. */
export const SPEECH_LOCALE: Record<PublicChatLanguage, string> = { en: 'en-US', es: 'es-US' };
const EVENT = 'dealeriq:website-chat-language';
/** Languages a store's configuration supports; defaults to both. One language hides the picker. */
const LanguagesContext = createContext<readonly PublicChatLanguage[]>(['en', 'es']);
export function ChatLanguagesProvider({ languages, children }: { languages: readonly PublicChatLanguage[]; children: ReactNode }) { return createElement(LanguagesContext.Provider, { value: languages }, children); }
export const useChatLanguages = () => useContext(LanguagesContext);

/** Device-only preference shared by the verification screen and the chat; survives the verification step. */
export function useWebsiteChatLanguage(enabled: boolean): [PublicChatLanguage, (next: PublicChatLanguage) => void] {
  const [lang, setLang] = useState<PublicChatLanguage>('en');
  const allowed = useChatLanguages();
  useEffect(() => {
    if (!enabled) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY); } catch { /* storage optional */ }
    setLang(initialPublicChatLanguage(saved, navigator.language ?? 'en'));
    const sync = (e: Event) => { const v = (e as CustomEvent<unknown>).detail; if (v === 'en' || v === 'es') setLang(v); };
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, [enabled]);
  const choose = useCallback((next: PublicChatLanguage) => {
    setLang(next);
    try { localStorage.setItem(PUBLIC_CHAT_LANGUAGE_KEY, next); } catch { /* storage optional */ }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }, []);
  return [enabled && allowed.includes(lang) ? lang : 'en', choose];
}

export const ENTRY_COPY = {
  en: {
    languageLabel: 'Chat language', checking: 'Checking your account…', showroomKicker: 'Your dealership. Your next drive.', vehicleKicker: 'Your vehicle. Your questions.',
    welcome: (d: string) => `Welcome to ${d}`, meet: 'Meet D.A.V.E.', meetSub: 'Dealership Automotive Virtual Expert',
    showroomIntro: 'Have a vehicle in mind? Tell me what caught your eye, or what you need from your next car.', vehicleIntro: 'Ask about this vehicle, explore its features, or take a guided walkaround.',
    topics: 'Conversation topics after verification', chipQuestions: 'Vehicle questions', chipWalk: 'Walkaround', chipCompare: 'Compare inventory', chipTrade: 'Trade-in', tradePrompt: 'Looking to trade in your vehicle?', tradeChosen: 'Trade-in selected. Verify your email to continue.', testDrive: 'You can also request a test drive; the dealership confirms availability and timing.',
    verifyRegion: 'Shopper verification', privateLink: 'A private link to your conversations', heading: 'Let’s get acquainted.', verifyFirst: 'Verify your email before chatting with D.A.V.E.',
    name: 'Name', email: 'Email', phone: 'Contact phone', phoneNote: 'Phone is required for contact, not SMS-verified. No text message will be sent.',
    consent: (d: string) => `I agree to share my name, verified email, contact phone and conversation with ${d} and receive a response about this inquiry. Not marketing or automated-text consent.`,
    wait: 'Please wait…', codeSent: 'Code sent', startVerified: 'Start verified chat', emailCode: 'Email me a code',
    checkEmail: (site?: string) => `Check your email. Enter the code here to keep chatting on this page${site ? ` inside the ${site} website` : ''}. No chat has started.`,
    emailEnglish: '', reverify: 'Please verify your email again to continue.', code: 'Verification code', checkingCode: 'Checking code…', verifyStart: 'Verify and start', newCode: 'Send a new code',
    errName: 'Enter your name', errSend: 'We could not send verification. Please try again later.', errContact: 'Enter your name and valid phone, and agree to dealer contact before continuing.', errGeneric: 'Verification is unavailable. Please try again.',
    errCodeFormat: 'Enter the numeric code from your email', errCode: 'That code is incorrect or expired. Check the newest email, or send a new code.', errVerify: 'Verification failed. Please try again.',
    aiNote: (d: string) => `D.A.V.E. is AI. Your name, verified email, contact phone and saved messages can be reviewed by authorized ${d} staff, including during chat. No microphone recordings are stored.`,
    inquiryNote: (d: string) => `After verification and your agreement, a ${d} inquiry is created with this conversation. D.A.V.E. opens here automatically when secure chat is active.`,
    aiNoteBasic: (d: string) => `D.A.V.E. is AI. Your name, verified email and saved messages can be reviewed by authorized ${d} staff, including during chat. No microphone recordings are stored.`, leadNote: 'Verification is not a marketing opt-in or a CRM lead.',
    details: 'Privacy & conversation details',
    details1: 'Contact requests and follow-up need separate consent. Test-drive requests require dealership confirmation. Account-linked chats are in My Chats; download or share a transcript, or request a private email link where supported. Older anonymous chats are not attached automatically.',
    details2: 'Install on supported phones below. On iPhone, use Safari → Share → Add to Home Screen, then sign in with the same email.', draft: 'Disclosures are drafts requiring legal review.',
  },
  es: {
    languageLabel: 'Idioma del chat', checking: 'Revisando su cuenta…', showroomKicker: 'Su concesionario. Su próximo auto.', vehicleKicker: 'Su vehículo. Sus preguntas.',
    welcome: (d: string) => `Bienvenido a ${d}`, meet: 'Conozca a D.A.V.E.', meetSub: 'Dealership Automotive Virtual Expert (experto virtual automotriz del concesionario)',
    showroomIntro: '¿Tiene un vehículo en mente? Dígame qué le llamó la atención o qué necesita de su próximo auto.', vehicleIntro: 'Pregunte por este vehículo, conozca sus características o haga un recorrido guiado.',
    topics: 'Temas de conversación después de verificar', chipQuestions: 'Preguntas del vehículo', chipWalk: 'Recorrido', chipCompare: 'Comparar inventario', chipTrade: 'Intercambio', tradePrompt: '¿Quiere dar su vehículo a cambio?', tradeChosen: 'Intercambio seleccionado. Verifique su correo para continuar.', testDrive: 'También puede pedir una prueba de manejo; el concesionario confirma disponibilidad y horario.',
    verifyRegion: 'Verificación del cliente', privateLink: 'Un enlace privado a sus conversaciones', heading: 'Conozcámonos.', verifyFirst: 'Verifique su correo antes de chatear con D.A.V.E.',
    name: 'Nombre', email: 'Correo electrónico', phone: 'Teléfono de contacto', phoneNote: 'El teléfono es obligatorio para contactarle, pero no se verifica por SMS. No se enviarán mensajes de texto.',
    consent: (d: string) => `Acepto compartir mi nombre, correo verificado, teléfono de contacto y esta conversación con ${d} y recibir una respuesta sobre esta consulta. No es consentimiento de mercadeo ni de mensajes de texto automáticos.`,
    wait: 'Espere un momento…', codeSent: 'Código enviado', startVerified: 'Iniciar chat verificado', emailCode: 'Enviarme un código',
    checkEmail: (site?: string) => `Revise su correo. Escriba el código aquí para seguir en esta página${site ? ` dentro del sitio de ${site}` : ''}. Aún no ha empezado ningún chat.`,
    emailEnglish: 'El correo con el código llega en inglés: busque “Your DealerIQ verification code”.', reverify: 'Verifique su correo de nuevo para continuar.', code: 'Código de verificación', checkingCode: 'Revisando el código…', verifyStart: 'Verificar y empezar', newCode: 'Enviar un código nuevo',
    errName: 'Escriba su nombre', errSend: 'No pudimos enviar la verificación. Inténtelo más tarde.', errContact: 'Escriba su nombre y un teléfono válido, y acepte el contacto del concesionario para continuar.', errGeneric: 'La verificación no está disponible. Inténtelo de nuevo.',
    errCodeFormat: 'Escriba el código numérico de su correo', errCode: 'El código es incorrecto o venció. Revise el correo más reciente o pida un código nuevo.', errVerify: 'La verificación falló. Inténtelo de nuevo.',
    aiNote: (d: string) => `D.A.V.E. es una IA. Su nombre, correo verificado, teléfono de contacto y mensajes guardados pueden ser revisados por personal autorizado de ${d}, incluso durante el chat. No se guardan grabaciones del micrófono.`,
    inquiryNote: (d: string) => `Después de verificar y con su autorización, se crea una consulta en ${d} con esta conversación. D.A.V.E. se abre aquí automáticamente cuando el chat seguro está activo.`,
    aiNoteBasic: (d: string) => `D.A.V.E. es una IA. Su nombre, correo verificado y mensajes guardados pueden ser revisados por personal autorizado de ${d}, incluso durante el chat. No se guardan grabaciones del micrófono.`, leadNote: 'Verificar su correo no es una suscripción de mercadeo ni crea un cliente potencial.',
    details: 'Privacidad y detalles de la conversación',
    details1: 'Las solicitudes de contacto y seguimiento requieren un consentimiento aparte. Las pruebas de manejo requieren confirmación del concesionario. Los chats vinculados a su cuenta están en My Chats; puede descargar o compartir la transcripción. Los chats anónimos anteriores no se vinculan automáticamente.',
    details2: 'Puede instalar la app en teléfonos compatibles abajo. En iPhone, use Safari → Compartir → Agregar a inicio y entre con el mismo correo.', draft: 'Las divulgaciones son borradores pendientes de revisión legal. Los enlaces legales están en inglés.',
  },
} as const;

export const CHAT_COPY = {
  en: {
    languageLabel: 'Chat language', meet: (a: string) => `Meet ${a}`, findNext: 'Find your next vehicle', intro: 'I can help you explore this dealership’s inventory, compare vehicles and answer questions about features. Tell me what you’re looking for and we’ll start there.', websiteVehicle: 'Website vehicle', starting: 'Starting chat…', start: 'Start chat',
    preNote: (a: string) => `${a} is an AI inventory assistant, not a person. A scan does not create a lead.`, optionalContact: 'Contact details are optional until you choose to request team follow-up.', noPrivate: 'Do not share private service, credit or payment records.', optionalShare: 'Sharing contact details and requesting follow-up require separate consent.',
    vwWelcome: (d: string) => `Welcome to ${d}!`, vwIntro: (a: string) => `I’m ${a}, your Volkswagen shopping assistant. Have a vehicle in mind? Tell me what caught your eye, or tell me what you need and I’ll help you explore what’s here.`,
    cardTitle: (s: string) => `Shop with D.A.V.E. · ${s}`, cardStart: 'Text chat with D.A.V.E.', cardNote: (s: string) => `Your verified sign-up created an inquiry for ${s}. Chat stays on this page unless you choose to share it using ${s}'s contact form.`, cardNoVoice: '', cardErr: 'D.A.V.E. could not answer',
    chat: 'Chat', browse: 'Browse inventory', tabs: 'Chat or browse', conversation: 'Conversation',
    saved: 'Messages are saved for authorized staff at this dealership to review, including while you chat. DealerIQ does not store microphone recordings.',
    linked: (d: string) => `Your ${d} inquiry is linked to this chat under your agreement. No marketing or automated-text consent was given.`,
    back: 'Back to results', pinned: (t: string) => `Pinned vehicle: ${t}`, talking: 'Talking about', noPrice: 'Price not published', listed: (p: string) => `Listed ${p}`, stock: 'Stock', you: 'You',
    opening: 'Opening this vehicle…', thinking: (a: string) => `${a} is thinking…`, message: (a: string) => `Message ${a}`, ask: (t: string) => `Ask about the ${t}`, example: 'e.g. Used SUV under $25k', send: 'Send message',
    startVoice: 'Start voice', stopVoice: 'Stop voice', interrupt: 'Interrupt', listening: 'Listening…', speaking: (a: string) => `${a} is speaking…`, thinkingShort: 'Thinking…', voiceOn: 'Voice on',
    micFrame: 'This website’s embedded chat window does not allow the microphone. Open voice chat in a new window below — your selected vehicle comes with you.',
    noVoice: 'Voice isn’t supported in this browser. You can keep typing.', micBlocked: 'Microphone permission is blocked. Allow the microphone for this site in your browser settings, or keep typing.', noMic: 'No microphone is available. You can keep typing.',
    newWindow: 'Open voice chat in a new window', voiceNote: 'The microphone turns on only after you tap Start voice. Voice uses your browser’s speech recognition and built-in voice; you can always type instead.',
    talkAbout: (t: string) => `Let's talk about the ${t}.`, replyErr: 'Reply unavailable', chatErr: 'Chat unavailable', selectErr: 'Selection unavailable', invErr: 'Inventory unavailable',
    followUp: 'Request team follow-up', followOff: 'Team follow-up is temporarily unavailable. No contact details are collected; please contact the dealership directly.',
    queued: (test: boolean) => `Your ${test ? 'TEST ' : ''}request is queued for the dealership team with this conversation. No appointment is booked and no message was sent.`,
    name: 'Name', email: 'Email', phone: 'Phone', contactNote: 'Provide email or phone for your requested follow-up. This is not permission for marketing or automated texts.',
    interest: 'Interest / payment preference', interestHint: 'Optional · cash, finance, lease or trade-up', appointment: 'Appointment request', apptNone: 'No appointment request', apptAppraisal: 'In-person appraisal request', apptDrive: 'Test-drive request', time: 'Preferred time (not booked)',
    consent: 'I consent to share this conversation and submitted details with this dealership’s BDC/sales team and request a response about this inquiry.', submit: 'Submit follow-up request', consentErr: 'Please explicitly consent before submitting.', requestErr: 'Request unavailable',
  },
  es: {
    languageLabel: 'Idioma del chat', meet: (a: string) => `Conozca a ${a}`, findNext: 'Encuentre su próximo vehículo', intro: 'Puedo ayudarle a explorar el inventario de este concesionario, comparar vehículos y responder preguntas sobre características. Dígame qué busca y empezamos.', websiteVehicle: 'Vehículo del sitio web', starting: 'Iniciando chat…', start: 'Iniciar chat',
    preNote: (a: string) => `${a} es un asistente de inventario con IA, no una persona. Escanear no crea un cliente potencial.`, optionalContact: 'Sus datos de contacto son opcionales hasta que pida seguimiento del equipo.', noPrivate: 'No comparta datos privados de servicio, crédito o pagos.', optionalShare: 'Compartir datos de contacto y pedir seguimiento requieren un consentimiento aparte.',
    vwWelcome: (d: string) => `¡Bienvenido a ${d}!`, vwIntro: (a: string) => `Soy ${a}, su asistente de compras Volkswagen. ¿Tiene un vehículo en mente? Dígame qué le llamó la atención o qué necesita, y le ayudo a explorar lo que tenemos.`,
    cardTitle: (s: string) => `Compre con D.A.V.E. · ${s}`, cardStart: 'Chatear por texto con D.A.V.E.', cardNote: (s: string) => `Su registro verificado creó una consulta para ${s}. El chat queda en esta página a menos que decida compartirlo con el formulario de contacto de ${s}.`, cardNoVoice: 'Este chat es solo por texto; no tiene voz.', cardErr: 'D.A.V.E. no pudo responder',
    chat: 'Chat', browse: 'Ver inventario', tabs: 'Chat o inventario', conversation: 'Conversación',
    saved: 'Los mensajes se guardan para que el personal autorizado de este concesionario los revise, incluso mientras chatea. DealerIQ no guarda grabaciones del micrófono.',
    linked: (d: string) => `Su consulta con ${d} está vinculada a este chat según su autorización. No se dio consentimiento de mercadeo ni de mensajes de texto automáticos.`,
    back: 'Volver a los resultados', pinned: (t: string) => `Vehículo fijado: ${t}`, talking: 'Hablando de', noPrice: 'Precio no publicado', listed: (p: string) => `Precio publicado ${p}`, stock: 'Inventario', you: 'Usted',
    opening: 'Abriendo este vehículo…', thinking: (a: string) => `${a} está pensando…`, message: (a: string) => `Mensaje para ${a}`, ask: (t: string) => `Pregunte por el ${t}`, example: 'p. ej. Busco una SUV por menos de $25,000', send: 'Enviar mensaje',
    startVoice: 'Activar voz', stopVoice: 'Detener voz', interrupt: 'Interrumpir', listening: 'Escuchando…', speaking: (a: string) => `${a} está hablando…`, thinkingShort: 'Pensando…', voiceOn: 'Voz activada',
    micFrame: 'La ventana de chat de este sitio no permite el micrófono. Abra el chat de voz en una ventana nueva abajo; su vehículo seleccionado se mantiene.',
    noVoice: 'Este navegador no admite voz. Puede seguir escribiendo.', micBlocked: 'El permiso del micrófono está bloqueado. Permita el micrófono para este sitio en su navegador o siga escribiendo.', noMic: 'No hay micrófono disponible. Puede seguir escribiendo.',
    newWindow: 'Abrir el chat de voz en una ventana nueva', voiceNote: 'El micrófono se activa solo cuando toca Activar voz. La voz usa el reconocimiento y la voz integrados de su navegador; siempre puede escribir.',
    talkAbout: (t: string) => `Hablemos del ${t}.`, replyErr: 'Respuesta no disponible', chatErr: 'Chat no disponible', selectErr: 'No se pudo seleccionar', invErr: 'Inventario no disponible',
    followUp: 'Pedir seguimiento del equipo', followOff: 'El seguimiento del equipo no está disponible por ahora. No se recopilan datos de contacto; comuníquese directamente con el concesionario.',
    queued: (test: boolean) => `Su solicitud${test ? ' de PRUEBA' : ''} quedó en la fila del equipo del concesionario junto con esta conversación. No se reservó ninguna cita ni se envió ningún mensaje.`,
    name: 'Nombre', email: 'Correo electrónico', phone: 'Teléfono', contactNote: 'Indique correo o teléfono para el seguimiento que pidió. Esto no autoriza mercadeo ni mensajes de texto automáticos.',
    interest: 'Interés / forma de pago', interestHint: 'Opcional · contado, financiamiento, arrendamiento o intercambio', appointment: 'Solicitud de cita', apptNone: 'Sin solicitud de cita', apptAppraisal: 'Solicitud de tasación en persona', apptDrive: 'Solicitud de prueba de manejo', time: 'Horario preferido (no reservado)',
    consent: 'Doy mi consentimiento para compartir esta conversación y los datos enviados con el equipo de ventas/BDC de este concesionario y pedir una respuesta sobre esta consulta.', submit: 'Enviar solicitud de seguimiento', consentErr: 'Marque su consentimiento antes de enviar.', requestErr: 'Solicitud no disponible',
  },
} as const;

/** Website browse-first entry (reviewed dealer website embeds): one copy for every store, English and Spanish. */
export const BROWSE_COPY = {
  en: {
    title: (d: string) => `Browse ${d} inventory`, sub: (a: string) => `Pick a car to ask ${a} about it, or save it to My Garage.`,
    searchLabel: 'Search inventory', searchHint: 'Make, model, VIN or stock number', search: 'Search', body: 'Body style', any: 'Any', maxPrice: 'Maximum price', sort: 'Sort', recommended: 'Recommended', low: 'Price: low to high', high: 'Price: high to low', clear: 'Clear',
    bodies: { SUV: 'SUV', Sedan: 'Sedan', Truck: 'Truck', Minivan: 'Minivan', Coupe: 'Coupe', Convertible: 'Convertible', Wagon: 'Wagon' } as Record<string, string>,
    count: (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'vehicle' : 'vehicles'}`, none: 'No vehicles match. Try a different search.',
    saved: 'Saved dealership inventory. Please confirm availability with the dealership before visiting.', live: 'Inventory recently confirmed by the dealership feed.',
    ask: (a: string) => `Ask ${a} about this one`, askAria: (a: string, t: string) => `Ask ${a} about the ${t}`, chat: (a: string) => `Chat with ${a}`,
    more: 'Show more vehicles', loading: 'Loading inventory…', error: 'Inventory is unavailable right now.', retry: 'Try again',
    noPrice: 'Price not published', miles: (n: number) => `${n.toLocaleString('en-US')} mi`, stock: 'Stock', noPhoto: 'Photo unavailable', viewing: 'The car you’re viewing',
    gate: (a: string, d: string) => `Browsing is open to everyone. Before a chat with ${a} starts, ${d} asks for your name, an email code and a contact phone.`,
    back: 'Back to inventory', results: 'Vehicles',
  },
  es: {
    title: (d: string) => `Explore el inventario de ${d}`, sub: (a: string) => `Elija un auto para preguntarle a ${a}, o guárdelo en Mi garaje.`,
    searchLabel: 'Buscar en el inventario', searchHint: 'Marca, modelo, VIN o número de inventario', search: 'Buscar', body: 'Tipo de carrocería', any: 'Cualquiera', maxPrice: 'Precio máximo', sort: 'Ordenar', recommended: 'Recomendados', low: 'Precio: de menor a mayor', high: 'Precio: de mayor a menor', clear: 'Borrar',
    bodies: { SUV: 'SUV', Sedan: 'Sedán', Truck: 'Camioneta', Minivan: 'Minivan', Coupe: 'Cupé', Convertible: 'Convertible', Wagon: 'Familiar' } as Record<string, string>,
    count: (n: number) => `${n.toLocaleString('es-US')} ${n === 1 ? 'vehículo' : 'vehículos'}`, none: 'Ningún vehículo coincide. Pruebe con otra búsqueda.',
    saved: 'Inventario guardado del concesionario. Confirme la disponibilidad con el concesionario antes de visitarlo.', live: 'Inventario confirmado recientemente por el concesionario.',
    ask: (a: string) => `Preguntar a ${a} por este`, askAria: (a: string, t: string) => `Preguntar a ${a} por el ${t}`, chat: (a: string) => `Chatear con ${a}`,
    more: 'Mostrar más vehículos', loading: 'Cargando inventario…', error: 'El inventario no está disponible en este momento.', retry: 'Intentar de nuevo',
    noPrice: 'Precio no publicado', miles: (n: number) => `${n.toLocaleString('es-US')} mi`, stock: 'Inventario', noPhoto: 'Foto no disponible', viewing: 'El auto que está viendo',
    gate: (a: string, d: string) => `Explorar está abierto a todos. Antes de iniciar un chat con ${a}, ${d} le pide su nombre, un código por correo y un teléfono de contacto.`,
    back: 'Volver al inventario', results: 'Vehículos',
  },
} as const;
