/** My Garage: a verified shopper's private saved vehicles. Pure helpers shared by the server functions and the screens. */
export type GarageState = "available" | "sold" | "unavailable" | "removed";
export type GarageRow = { id: string; token: string; savedAt: string; notes: string; dealer: string; title: string; stock: string | null; state: GarageState };
export type GarageCard = GarageRow & { price: number | null; photo: string | null };
export type GarageLang = "en" | "es";

export const GARAGE_NOTE_MAX = 2000;
export const GARAGE_TOKEN = /^[a-z0-9]{8,32}$/;
const STATES: readonly GarageState[] = ["available", "sold", "unavailable", "removed"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the database's list answer; a row with a missing id, link code or unknown status is dropped rather than guessed. */
export function readGarageRows(value: unknown): GarageRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((x): GarageRow[] => {
    if (!x || typeof x !== "object") return [];
    const r = x as Record<string, unknown>;
    const id = r["id"], token = r["token"], state = r["state"], savedAt = r["saved_at"];
    if (typeof id !== "string" || !UUID.test(id) || typeof token !== "string" || !GARAGE_TOKEN.test(token) || typeof savedAt !== "string") return [];
    if (typeof state !== "string" || !STATES.includes(state as GarageState)) return [];
    const text = (k: string) => (typeof r[k] === "string" ? (r[k] as string).trim() : "");
    return [{ id, token, savedAt, state: state as GarageState, notes: typeof r["notes"] === "string" ? (r["notes"] as string) : "", dealer: text("dealer"), title: text("title") || "Vehicle", stock: text("stock") || null }];
  });
}

/** A listed price is shown only for a car that is still available; a sold or unlisted car never shows a price. */
export const garagePrice = (state: GarageState, price: number | null) => (state === "available" && typeof price === "number" && price > 0 ? price : null);
/** The car's own page can be reopened unless the listing is gone. */
export const canReopen = (state: GarageState) => state !== "removed";
export function cleanNote(note: string): string | null { const n = note.trim(); return n.length > GARAGE_NOTE_MAX ? null : n; }

const KNOWN = /Verify your email|no longer listed|garage is full|up to 2,000|not in your garage/i;
/** Only the database's own shopper-facing refusals are passed through; anything else becomes a plain retry message. */
export const garageError = (message: string | undefined, fallback: string) => (message && KNOWN.test(message) ? message : fallback);

const PENDING = "dealeriq.garage.pending";
/** The car a visitor asked to save before verifying. Kept for this tab only and taken exactly once after verification. */
export function rememberPendingSave(token: string, title: string) { if (!GARAGE_TOKEN.test(token)) return; try { sessionStorage.setItem(PENDING, JSON.stringify({ token, title: title.slice(0, 200) })); } catch { /* the open form still holds it */ } }
export function takePendingSave(): { token: string; title: string | null } | null {
  try {
    const raw = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== "object") return null;
    const token = (v as Record<string, unknown>)["token"], title = (v as Record<string, unknown>)["title"];
    return typeof token === "string" && GARAGE_TOKEN.test(token) ? { token, title: typeof title === "string" && title.trim() ? title.trim() : null } : null;
  } catch { return null; }
}
export function clearPendingSave() { try { sessionStorage.removeItem(PENDING); } catch { /* nothing kept */ } }

export const GARAGE_COPY = {
  en: {
    garage: "My Garage", save: "Save to My Garage", saving: "Saving…", saved: "Saved in My Garage", savedToast: (t: string | null) => (t ? `${t} is saved in My Garage.` : "Saved in My Garage."), already: (t: string | null) => (t ? `${t} was already in My Garage.` : "Already in My Garage."),
    verifyTitle: "Verify your email to use My Garage", verifyBody: "My Garage is private to you. Verify your email once and your saved cars and notes follow you to any phone or computer. This does not send your details to the dealership.",
    verifyPending: (t: string) => `${t} will be saved as soon as you're verified.`, email: "Email", send: "Email me a code", sending: "Sending…", sentTo: (e: string) => `We sent a code to ${e}. Enter it here; no need to leave this page.`,
    code: "6-digit code from your email", verify: "Verify & continue", verifying: "Checking…", newCode: "Use a different email or send a new code",
    errEmail: "We couldn't send the code. Check the email address and try again.", errCode: "That code didn't work. Check it or send a new one.", errCodeFormat: "Enter the numeric code from your email.",
    errSave: "This car could not be saved. Please try again.", errLoad: "Your garage could not be loaded. Please try again.", errNote: "Your note could not be saved. Please try again.", errRemove: "This car could not be removed. Please try again.",
    retry: "Try again", loading: "Loading your garage…", empty: "No saved cars yet. Tap Save to My Garage on any car to keep it here.", emptyStore: (d: string) => `No saved cars at ${d} yet. Tap Save to My Garage on any car to keep it here.`,
    privacy: "Only you can see your garage and notes. The dealership cannot read them.", stock: "Stock", savedOn: "Saved", price: "Listed price", noPrice: "Price available from the dealership",
    state: { available: "Available", sold: "Sold", unavailable: "No longer available", removed: "No longer listed" },
    reopen: "Reopen with D.A.V.E.", reopenHere: "Back to this car with D.A.V.E.", view: "View vehicle page", notes: "My private notes", notesPh: "What did you like? What do you want to ask?", saveNote: "Save note", noteSaved: "Note saved.",
    remove: "Remove", removeTitle: (t: string) => `Remove ${t} from My Garage?`, removeBody: "The car and your private notes for it will be deleted. This cannot be undone.", cancel: "Cancel", removeConfirm: "Remove car", removed: "Removed from My Garage.",
    all: "See all my saved cars", noPhoto: "Photo unavailable", signedInAs: (e: string) => `Verified as ${e}`,
  },
  es: {
    garage: "Mi garaje", save: "Guardar en Mi garaje", saving: "Guardando…", saved: "Guardado en Mi garaje", savedToast: (t: string | null) => (t ? `${t} se guardó en Mi garaje.` : "Guardado en Mi garaje."), already: (t: string | null) => (t ? `${t} ya estaba en Mi garaje.` : "Ya estaba en Mi garaje."),
    verifyTitle: "Verifique su correo para usar Mi garaje", verifyBody: "Mi garaje es privado. Verifique su correo una vez y sus autos guardados y notas lo acompañan en cualquier teléfono o computadora. Esto no envía sus datos al concesionario.",
    verifyPending: (t: string) => `${t} se guardará en cuanto se verifique.`, email: "Correo", send: "Enviarme un código", sending: "Enviando…", sentTo: (e: string) => `Enviamos un código a ${e}. Escríbalo aquí; no necesita salir de esta página.`,
    code: "Código de 6 dígitos de su correo", verify: "Verificar y continuar", verifying: "Verificando…", newCode: "Usar otro correo o enviar un código nuevo",
    errEmail: "No pudimos enviar el código. Revise el correo e inténtelo de nuevo.", errCode: "Ese código no funcionó. Revíselo o pida uno nuevo.", errCodeFormat: "Escriba el código numérico de su correo.",
    errSave: "No se pudo guardar este auto. Inténtelo de nuevo.", errLoad: "No se pudo cargar su garaje. Inténtelo de nuevo.", errNote: "No se pudo guardar su nota. Inténtelo de nuevo.", errRemove: "No se pudo quitar este auto. Inténtelo de nuevo.",
    retry: "Reintentar", loading: "Cargando su garaje…", empty: "Aún no tiene autos guardados. Toque Guardar en Mi garaje en cualquier auto para tenerlo aquí.", emptyStore: (d: string) => `Aún no tiene autos guardados en ${d}. Toque Guardar en Mi garaje en cualquier auto para tenerlo aquí.`,
    privacy: "Solo usted puede ver su garaje y sus notas. El concesionario no puede leerlas.", stock: "Inventario", savedOn: "Guardado", price: "Precio publicado", noPrice: "Precio disponible en el concesionario",
    state: { available: "Disponible", sold: "Vendido", unavailable: "Ya no está disponible", removed: "Ya no está publicado" },
    reopen: "Reabrir con D.A.V.E.", reopenHere: "Volver a este auto con D.A.V.E.", view: "Ver página del vehículo", notes: "Mis notas privadas", notesPh: "¿Qué le gustó? ¿Qué quiere preguntar?", saveNote: "Guardar nota", noteSaved: "Nota guardada.",
    remove: "Quitar", removeTitle: (t: string) => `¿Quitar ${t} de Mi garaje?`, removeBody: "El auto y sus notas privadas se eliminarán. Esto no se puede deshacer.", cancel: "Cancelar", removeConfirm: "Quitar auto", removed: "Se quitó de Mi garaje.",
    all: "Ver todos mis autos guardados", noPhoto: "Foto no disponible", signedInAs: (e: string) => `Verificado como ${e}`,
  },
} as const;
