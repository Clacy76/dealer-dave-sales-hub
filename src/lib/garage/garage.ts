/** My Garage: a verified shopper's private saved vehicles. Pure helpers shared by the server functions and the screens. */
export type GarageState = "available" | "sold" | "unavailable" | "removed";
export type GarageRow = { id: string; token: string; savedAt: string; notes: string; dealer: string; title: string; stock: string | null; state: GarageState };
export type GarageCard = GarageRow & { price: number | null; photo: string | null; mileage?: number | null };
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

/** Opens the car's own page at its D.A.V.E. chat. Only the public link code travels; a private note is never part of the link or the chat. */
export const askDavePath = (token: string) => `/v/${token}#daive-chat`;
/** Initials for the header: from the account's name when it has one, otherwise the first letter of the email. */
export function garageInitials(name: unknown, email: string | null | undefined): string {
  const words = typeof name === "string" ? name.trim().split(/\s+/).filter(Boolean) : [];
  if (words.length) return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1]?.[0] ?? "" : "")).toUpperCase();
  return (email?.trim()[0] ?? "").toUpperCase();
}
/** Search inside the shopper's own saved cars: every typed word must appear in the title, stock number or dealership. Notes are not searched. */
export function filterGarage<T extends Pick<GarageRow, "title" | "stock" | "dealer">>(cards: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return cards;
  return cards.filter((c) => { const hay = `${c.title} ${c.stock ?? ""} ${c.dealer}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
}
/** The two cars to compare: both when the garage holds exactly two, otherwise exactly the two the shopper picked. */
export function comparePair<T extends { id: string }>(cards: T[], chosen: string[]): [T, T] | null {
  const pool = cards.length === 2 ? cards : cards.filter((c) => chosen.includes(c.id));
  const a = pool[0], b = pool[1];
  return pool.length === 2 && a && b ? [a, b] : null;
}
/** At most two picks: tapping a picked car drops it, and a third pick is ignored until one is dropped. */
export const toggleCompare = (chosen: string[], id: string) => (chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length >= 2 ? chosen : [...chosen, id]);

export const GARAGE_UI = {
  en: {
    count: (n: number) => (n === 1 ? "1 saved vehicle" : `${n} saved vehicles`), privateNotes: "Private notes", miles: (n: number) => `${n.toLocaleString("en-US")} mi`,
    askDave: "Ask DAVE", askDaveAbout: (t: string) => `Ask DAVE about ${t}`, editNote: "Edit note", editNoteFor: (t: string) => `Edit note for ${t}`, addNote: "Add a private note", noNote: "No note yet",
    removeAria: (t: string) => `Remove ${t} from My Garage`, compareBoth: "Compare both vehicles", compare: "Compare vehicles", chooseTwo: "Choose two vehicles to compare", chosen: (n: number) => `${n} of 2 chosen`,
    showCompare: "Compare these two", change: "Choose different vehicles", price: "Price", mileage: "Mileage", availability: "Availability", note: "My private note", unknown: "Not listed",
    notePrivate: "Your notes stay private. They are never sent to DAVE or the dealership.", navLabel: "My Garage navigation", search: "Search", dave: "DAVE",
    searchLabel: "Search your saved vehicles", searchPh: "Year, make, model or stock number", searchNone: "No saved vehicle matches that search.", browse: (d: string) => `Search more vehicles at ${d}`,
    account: "Account and language", language: "Language", conversations: "My D.A.V.E. conversations",
  },
  es: {
    count: (n: number) => (n === 1 ? "1 vehículo guardado" : `${n} vehículos guardados`), privateNotes: "Notas privadas", miles: (n: number) => `${n.toLocaleString("en-US")} mi`,
    askDave: "Preguntar a DAVE", askDaveAbout: (t: string) => `Preguntar a DAVE sobre ${t}`, editNote: "Editar nota", editNoteFor: (t: string) => `Editar nota de ${t}`, addNote: "Agregar una nota privada", noNote: "Aún sin nota",
    removeAria: (t: string) => `Quitar ${t} de Mi garaje`, compareBoth: "Comparar ambos vehículos", compare: "Comparar vehículos", chooseTwo: "Elija dos vehículos para comparar", chosen: (n: number) => `${n} de 2 elegidos`,
    showCompare: "Comparar estos dos", change: "Elegir otros vehículos", price: "Precio", mileage: "Millaje", availability: "Disponibilidad", note: "Mi nota privada", unknown: "No publicado",
    notePrivate: "Sus notas son privadas. Nunca se envían a DAVE ni al concesionario.", navLabel: "Navegación de Mi garaje", search: "Buscar", dave: "DAVE",
    searchLabel: "Buscar en sus vehículos guardados", searchPh: "Año, marca, modelo o número de inventario", searchNone: "Ningún vehículo guardado coincide con esa búsqueda.", browse: (d: string) => `Buscar más vehículos en ${d}`,
    account: "Cuenta e idioma", language: "Idioma", conversations: "Mis conversaciones con D.A.V.E.",
  },
} as const;

export const garageMoney = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const GARAGE_DOT: Record<GarageState, string> = { available: "bg-success", sold: "bg-destructive", unavailable: "bg-muted-foreground", removed: "bg-muted-foreground" };
