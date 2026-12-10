/** Daily feeds run after the vendor's 6:00 a.m. Central export (default 6:30 America/Chicago, DST-aware). */
export const VENDOR_EXPORT_RUN = { hour: 6, minute: 30, timeZone: "America/Chicago" } as const;

function zoneOffsetMs(at: Date, timeZone: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(at).map((x) => [x.type, x.value]));
  return Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!, +p["hour"]!, +p["minute"]!, +p["second"]!) - at.getTime();
}

/** Next instant strictly after `now` at the given local wall time. */
export function nextDailyRun(now: Date, run: { hour: number; minute: number; timeZone: string } = VENDOR_EXPORT_RUN): Date {
  const local = new Date(now.getTime() + zoneOffsetMs(now, run.timeZone));
  for (let d = 0; d < 3; d++) {
    const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d, run.hour, run.minute);
    const guess = new Date(wall - zoneOffsetMs(new Date(wall), run.timeZone));
    const at = new Date(wall - zoneOffsetMs(guess, run.timeZone));
    if (at.getTime() > now.getTime()) return at;
  }
  throw new Error("Could not compute next daily run");
}

/** Successful runs: daily (>= 1440 min) sources align to the vendor export; others keep their interval. */
export function nextRunAfterSuccess(now: Date, scheduleMinutes: number): Date {
  return scheduleMinutes >= 1440 ? nextDailyRun(now) : new Date(now.getTime() + scheduleMinutes * 60_000);
}
