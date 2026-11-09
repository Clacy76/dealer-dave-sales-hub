/** Pure calendar helpers (local device time). */
export function startOfWeek(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - s.getDay());
  return s;
}
export function weekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}
export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
/** Builds a booking window; rejects past starts and invalid durations. */
export function bookingWindow(date: string, time: string, minutes: number, now = new Date()): { starts: Date; ends: Date } | { error: string } {
  const starts = new Date(`${date}T${time}`);
  if (Number.isNaN(starts.getTime())) return { error: "Choose a valid date and time." };
  if (!(minutes >= 15 && minutes <= 480)) return { error: "Length must be 15 minutes to 8 hours." };
  if (starts.getTime() < now.getTime() - 60_000) return { error: "That time has already passed." };
  return { starts, ends: new Date(starts.getTime() + minutes * 60_000) };
}
export const APPOINTMENT_KINDS = { test_drive: "Test drive", visit: "Showroom visit", delivery: "Delivery", phone: "Phone call" } as const;
export type AppointmentKind = keyof typeof APPOINTMENT_KINDS;
