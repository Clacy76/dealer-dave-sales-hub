/** Customer app first-launch welcome. A device note only: it never authorizes anything and never leaves the browser. */
export type WelcomeLang = "en" | "es";
export const WELCOME_KEY = "dealeriq.customer.welcome.v1";
export type WelcomeOutcome = "done" | "skipped";

/**
 * Shown by itself only on a true first open of the customer app: never again once finished or skipped,
 * never for someone signed in (staff or a returning verified shopper) and never when this device already holds a shortlist.
 */
export function shouldAutoWelcome(input: { stored: string | null; authLoading: boolean; signedIn: boolean; hasShopperData: boolean }): boolean {
  if (input.authLoading || input.signedIn || input.hasShopperData) return false;
  return input.stored !== "done" && input.stored !== "skipped";
}
export function readWelcome(): string | null { try { return localStorage.getItem(WELCOME_KEY); } catch { return "skipped"; } }
export function rememberWelcome(outcome: WelcomeOutcome) { try { localStorage.setItem(WELCOME_KEY, outcome); } catch { /* shown again next time at worst */ } }

export const WELCOME_COPY = {
  en: {
    title: "Hi, welcome to Dealer IQ!", body: "Scan the vehicle, ask DAVE your questions, and request a test drive. A salesperson will bring you the keys.",
    skip: "Skip", close: "Close", video: "How Dealer IQ works: scan, ask, drive", tapToPlay: "Tap to play", soundOn: "Turn sound on", soundOff: "Turn sound off",
    failed: "The video couldn't be played. You can continue without it.", next: "What would you like to do next?", scan: "Scan a vehicle", browse: "Browse inventory",
    browseHelp: "Inventory opens from a dealership's own code. Scan any vehicle or showroom QR code at the store to browse its cars with DAVE.", howItWorks: "How it works", language: "Language",
  },
  es: {
    title: "¡Hola, bienvenido a Dealer IQ!", body: "Escanee el vehículo, hágale sus preguntas a DAVE y solicite una prueba de manejo. Un vendedor le llevará las llaves.",
    skip: "Omitir", close: "Cerrar", video: "Cómo funciona Dealer IQ: escanee, pregunte, maneje", tapToPlay: "Toque para reproducir", soundOn: "Activar sonido", soundOff: "Silenciar",
    failed: "No se pudo reproducir el video. Puede continuar sin él.", next: "¿Qué le gustaría hacer ahora?", scan: "Escanear un vehículo", browse: "Ver inventario",
    browseHelp: "El inventario se abre desde el código del concesionario. Escanee cualquier código QR de un vehículo o de la sala de exhibición para ver sus autos con DAVE.", howItWorks: "Cómo funciona", language: "Idioma",
  },
} as const;
