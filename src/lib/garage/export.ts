/** My Garage → HarborShield 360: the shopper's own one-time, opt-in copy of chosen saved cars. Pure rules shared by server, screens and tests. */
import type { GarageLang, GarageState } from "./garage";

export const EXPORT_STATE = /^[A-Za-z0-9._~-]{16,256}$/;
export const EXPORT_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
export const EXPORT_CODE = /^[a-f0-9]{64}$/;
export const EXPORT_VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
export const EXPORT_MAX = 50;

/** A configured destination counts only as an exact https origin: no path, query, sign-in part or other scheme. Anything else is "not configured". */
export function trustedOrigin(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().replace(/\/+$/, "");
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && u.origin === value ? u.origin : null;
  } catch { return null; }
}
export const harborStartUrl = (origin: string) => `${origin}/dealer-iq`;
/** The only place a shopper is ever sent back to, carrying only a one-time code or a refusal plus the caller's own state. */
export function harborCallbackUrl(origin: string, state: string, result: { code: string } | { error: "access_denied" }): string | null {
  if (!EXPORT_STATE.test(state)) return null;
  const u = new URL("/dealer-iq/callback", origin);
  if ("code" in result) { if (!EXPORT_CODE.test(result.code)) return null; u.searchParams.set("code", result.code); } else u.searchParams.set("error", "access_denied");
  u.searchParams.set("state", state);
  return u.toString();
}

export type ExportRow = { id: string; token: string; savedAt: string; dealer: string; year: number | null; make: string; model: string; trim: string | null; state: GarageState; note?: string };
export type ExportExtra = { price: number | null; photo: string | null; mileage: number | null };
export type ExportVehicle = { id: string; year: number | null; make: string; model: string; trim: string | null; price: number | null; mileage: number | null; photoUrl: string | null; dealer: string; availability: string; savedAt: string; note?: string };
export type ExportPayload = { version: 1; vehicles: ExportVehicle[] };

const STATES: GarageState[] = ["available", "sold", "unavailable", "removed"];
export function readExportRows(value: unknown): ExportRow[] {
  const list = value && typeof value === "object" ? (value as Record<string, unknown>)["vehicles"] : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((x): ExportRow[] => {
    if (!x || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    const id = o["id"], token = o["token"], saved = o["saved_at"], state = o["state"];
    if (typeof id !== "string" || !/^dq_[a-f0-9]{40}$/.test(id) || typeof token !== "string" || typeof saved !== "string" || !STATES.includes(state as GarageState)) return [];
    const when = new Date(saved);
    if (Number.isNaN(when.getTime())) return [];
    const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
    return [{ id, token, savedAt: when.toISOString(), dealer: str("dealer"), year: typeof o["year"] === "number" && Number.isInteger(o["year"]) ? (o["year"] as number) : null,
      make: str("make"), model: str("model"), trim: str("trim") || null, state: state as GarageState, ...(str("note") ? { note: str("note") } : {}) }];
  }).slice(0, EXPORT_MAX);
}
/** Exactly the agreed fields and nothing else. A note is present only when the database returned one, which it does only with the shopper's tick. */
export function exportPayload(rows: ExportRow[], extras: Map<string, ExportExtra>): ExportPayload {
  return { version: 1, vehicles: rows.map((r) => {
    const e = extras.get(r.token);
    const num = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null);
    const photo = e?.photo && /^https:\/\//.test(e.photo) ? e.photo : null;
    return { id: r.id, year: r.year, make: r.make, model: r.model, trim: r.trim, price: r.state === "available" ? num(e?.price) : null, mileage: num(e?.mileage), photoUrl: photo,
      dealer: r.dealer, availability: r.state, savedAt: r.savedAt, ...(r.note ? { note: r.note } : {}) };
  }) };
}

export const EXPORT_COPY: Record<GarageLang, {
  send: string; sendHelp: string; title: string; intro: (host: string) => string; choose: string; selectAll: string; clearAll: string; notes: string; notesHelp: string;
  shared: string; notShared: string; approve: (n: number) => string; cancel: string; none: string; working: string; unavailable: string; invalid: string; back: string; restart: string;
  verify: string; empty: string; failed: string; hasNote: string;
}> = {
  en: {
    send: "Send to HarborShield 360", sendHelp: "Opens HarborShield 360, where you start the import. Nothing is sent until you choose cars and agree.",
    title: "Send saved cars to HarborShield 360", intro: (h) => `HarborShield 360 (${h}) asked for a copy of cars from your My Garage. You choose what is sent. This is a one-time copy; your garage here stays as it is.`,
    choose: "Choose the cars to send", selectAll: "Select all", clearAll: "Clear all", notes: "Include my private notes", notesHelp: "Off unless you turn it on. Notes are sent only for the cars you choose.",
    shared: "Sent for each car: year, make, model, trim, price, mileage, one photo, dealership name, availability and the date you saved it.",
    notShared: "Never sent: your name, email, phone, conversations with DAVE or anything from the dealership's records.",
    approve: (n) => (n === 1 ? "Send 1 car" : `Send ${n} cars`), cancel: "Cancel", none: "Choose at least one car to continue.", working: "One moment…",
    unavailable: "Sending to HarborShield 360 is not available yet.", invalid: "This request is not valid or is incomplete. Please start again from HarborShield 360.", back: "Back to My Garage", restart: "Open HarborShield 360",
    verify: "Verify your email to choose which saved cars to send.", empty: "You have no saved cars to send yet.", failed: "That didn't work. Please try again, or cancel.", hasNote: "Has a private note",
  },
  es: {
    send: "Enviar a HarborShield 360", sendHelp: "Abre HarborShield 360, donde usted inicia la importación. No se envía nada hasta que elija los autos y acepte.",
    title: "Enviar autos guardados a HarborShield 360", intro: (h) => `HarborShield 360 (${h}) solicitó una copia de autos de Mi garaje. Usted elige qué se envía. Es una copia única; su garaje aquí queda igual.`,
    choose: "Elija los autos que desea enviar", selectAll: "Seleccionar todos", clearAll: "Quitar todos", notes: "Incluir mis notas privadas", notesHelp: "Desactivado a menos que usted lo active. Las notas se envían solo para los autos que elija.",
    shared: "Se envía por cada auto: año, marca, modelo, versión, precio, millaje, una foto, nombre del concesionario, disponibilidad y la fecha en que lo guardó.",
    notShared: "Nunca se envía: su nombre, correo, teléfono, conversaciones con DAVE ni nada de los registros del concesionario.",
    approve: (n) => (n === 1 ? "Enviar 1 auto" : `Enviar ${n} autos`), cancel: "Cancelar", none: "Elija al menos un auto para continuar.", working: "Un momento…",
    unavailable: "El envío a HarborShield 360 aún no está disponible.", invalid: "Esta solicitud no es válida o está incompleta. Comience de nuevo desde HarborShield 360.", back: "Volver a Mi garaje", restart: "Abrir HarborShield 360",
    verify: "Verifique su correo para elegir qué autos guardados enviar.", empty: "Aún no tiene autos guardados para enviar.", failed: "No funcionó. Inténtelo de nuevo o cancele.", hasNote: "Tiene una nota privada",
  },
};
