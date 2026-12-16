import type { GuestMode } from "./traffic";

/** Guest Mode wording, English and Spanish. One place so the gate, the notice and the chat stay consistent. */
export const GUEST_COPY = {
  en: {
    remaining: (n: number, mode: GuestMode) => mode === "open" ? "You're chatting as a guest. No sign-up needed." : n > 0 ? `You're chatting as a guest. ${n} more ${n === 1 ? "answer" : "answers"} before D.A.V.E. asks you to save this conversation.` : "Save this conversation to keep chatting with D.A.V.E.",
    voiceLater: "Voice chat opens after you save your conversation. Text chat works right away.",
    titleLimit: "Save My Conversation & Continue",
    bodyLimit: "You've had a good look around. Save this conversation with your email to keep asking questions. Your chat stays right here.",
    bodyAction: "D.A.V.E. can help with that once you save this conversation with your email. Your chat and your question stay right here.",
    bodyTeam: "Save this conversation with your email so the team knows what you've already asked. Your chat stays right here.",
    first: "First name", email: "Email", phone: "Phone (optional)",
    share: (dealer: string) => `I agree to share my details and this conversation with ${dealer} so their team can help me with this vehicle.`,
    marketing: (dealer: string) => `Optional: ${dealer} may also send me offers and news. I can stop these at any time.`,
    send: "Email me a code", sending: "Sending…", code: "6-digit code from your email", verify: "Verify & continue", verifying: "Checking…", newCode: "Use a different email or send a new code",
    sentTo: (email: string) => `We sent a code to ${email}. Enter it here; no need to leave this page.`,
    keep: "Keep browsing", salesperson: "I'm on the lot: send a salesperson", salespersonSent: "The team has been alerted that a guest here would like help. Please stay near the vehicle; nobody has your contact details.",
    saved: "Saved. Your conversation continues here.", pending: "Your question is kept and will be sent as soon as you're verified:",
    errName: "Enter your first name.", errShare: "Please tick the box to share this conversation with the dealership.", errEmail: "We couldn't send the code. Check the email address and try again.", errCode: "That code didn't work. Check it or send a new one.", errCodeFormat: "Enter the numeric code from your email.",
    notice: (dealer: string) => `${dealer} counts visits to this page to help its team. No location, device fingerprint or personal details are collected, and a random code remembers this browser for 30 days.`,
    optOut: "Don't count my visit", optedOut: "Visit counting is off for this browser.", optIn: "Turn back on",
  },
  es: {
    remaining: (n: number, mode: GuestMode) => mode === "open" ? "Está conversando como invitado. No necesita registrarse." : n > 0 ? `Está conversando como invitado. ${n} ${n === 1 ? "respuesta más" : "respuestas más"} antes de que D.A.V.E. le pida guardar esta conversación.` : "Guarde esta conversación para seguir hablando con D.A.V.E.",
    voiceLater: "El chat de voz se abre después de guardar su conversación. El chat de texto funciona de inmediato.",
    titleLimit: "Guardar mi conversación y continuar",
    bodyLimit: "Ya dio un buen vistazo. Guarde esta conversación con su correo para seguir preguntando. Su chat se queda aquí mismo.",
    bodyAction: "D.A.V.E. puede ayudarle con eso cuando guarde esta conversación con su correo. Su chat y su pregunta se quedan aquí.",
    bodyTeam: "Guarde esta conversación con su correo para que el equipo sepa lo que ya preguntó. Su chat se queda aquí.",
    first: "Nombre", email: "Correo", phone: "Teléfono (opcional)",
    share: (dealer: string) => `Acepto compartir mis datos y esta conversación con ${dealer} para que su equipo me ayude con este vehículo.`,
    marketing: (dealer: string) => `Opcional: ${dealer} también puede enviarme ofertas y novedades. Puedo cancelarlas cuando quiera.`,
    send: "Enviarme un código", sending: "Enviando…", code: "Código de 6 dígitos de su correo", verify: "Verificar y continuar", verifying: "Verificando…", newCode: "Usar otro correo o enviar un código nuevo",
    sentTo: (email: string) => `Enviamos un código a ${email}. Escríbalo aquí; no necesita salir de esta página.`,
    keep: "Seguir viendo", salesperson: "Estoy en el lote: envíen un vendedor", salespersonSent: "El equipo fue avisado de que un invitado aquí desea ayuda. Quédese cerca del vehículo; nadie tiene sus datos de contacto.",
    saved: "Guardado. Su conversación continúa aquí.", pending: "Su pregunta se conserva y se enviará en cuanto se verifique:",
    errName: "Escriba su nombre.", errShare: "Marque la casilla para compartir esta conversación con el concesionario.", errEmail: "No pudimos enviar el código. Revise el correo e inténtelo de nuevo.", errCode: "Ese código no funcionó. Revíselo o pida uno nuevo.", errCodeFormat: "Escriba el código numérico de su correo.",
    notice: (dealer: string) => `${dealer} cuenta las visitas a esta página para ayudar a su equipo. No se recopila ubicación, huella del dispositivo ni datos personales, y un código aleatorio recuerda este navegador por 30 días.`,
    optOut: "No contar mi visita", optedOut: "El conteo de visitas está desactivado en este navegador.", optIn: "Volver a activar",
  },
} as const;
export type GuestLang = keyof typeof GUEST_COPY;
