/**
 * Dealer IQ Baseball Sales League: pure rules shared by the game page, the dashboard card and tests.
 * The database (`league_week_stats`, `league_pairings`, `league_finalize_week`) is the scoring authority;
 * `pairings` mirrors `league_pairings` exactly so the schedule can be tested without a database.
 */
export const POINTS = { call: 1, callDailyMax: 10, ab: 3, on: 7, hr: 25, csi: 5, dave: 5, scan: 2 } as const;

export const LEGEND: readonly { play: string; means: string; pts: string }[] = [
  { play: "Connected call", means: "Up to 10 a day", pts: "+1" },
  { play: "At bat (AB)", means: "Confirmed appointment, once", pts: "+3" },
  { play: "On base (ON)", means: "Appointment arrives, manager confirmed", pts: "+7" },
  { play: "Home run (HR)", means: "Delivery, manager confirmed", pts: "+25" },
  { play: "Qualifying CSI", means: "Verified survey", pts: "+5" },
  { play: "D.A.V.E. handoff", means: "Accepted and qualified, once", pts: "+5" },
  { play: "Card scan", means: "Verified shopper, once a week", pts: "+2" },
  { play: "Foul (F)", means: "Missed appointment", pts: "0" },
  { play: "Left on base (LOB)", means: "Checked in, still open", pts: "0" },
  { play: "Out", means: "Closed lost", pts: "0" },
  { play: "D.A.V.E. chats", means: "Raw interactions", pts: "0" },
];

export type Pair = { home: string; away: string | null };

/** Circle-method round robin. An odd roster adds one bye per round: roster[round mod n]. Rounds never reset. */
export function pairings(roster: readonly string[], round: number): Pair[] {
  const n = roster.length;
  if (n < 2 || round < 0 || !Number.isInteger(round)) return [];
  const arr: (string | null)[] = n % 2 === 1 ? [...roster, null] : [...roster];
  const m = arr.length;
  const ring = Array.from({ length: m - 1 }, (_, i) => arr[(i + round) % (m - 1)] as string);
  const out: Pair[] = [{ home: ring[0]!, away: arr[m - 1] ?? null }];
  for (let i = 1; i < m / 2; i++) out.push({ home: ring[i]!, away: ring[m - 1 - i]! });
  return out;
}
export const byeOf = (roster: readonly string[], round: number) => pairings(roster, round).find((p) => p.away === null)?.home ?? null;

/** Win percentage with half credit for a tie; null until a game has been played. A bye is never a game. */
export function winPct(w: number, l: number, t: number): number | null {
  const games = w + l + t;
  return games > 0 ? (w + t / 2) / games : null;
}
export const fmtPct = (p: number | null) => (p === null ? "—" : p >= 1 ? "1.000" : p.toFixed(3).replace(/^0/, ""));

export type StandingRow = { user_id: string; w: number; l: number; t: number; challenges: number };
/** Best percentage first; people with no games yet go last. Works when reps have played different numbers of games. */
export function sortStandings<T extends StandingRow>(rows: readonly T[], nameOf: (id: string) => string): T[] {
  return [...rows].sort((a, b) => {
    const pa = winPct(a.w, a.l, a.t), pb = winPct(b.w, b.l, b.t);
    if (pa === null || pb === null) { if (pa !== pb) return pa === null ? 1 : -1; }
    else if (pa !== pb) return pb - pa;
    return b.w - a.w || nameOf(a.user_id).localeCompare(nameOf(b.user_id)) || a.user_id.localeCompare(b.user_id);
  });
}

/** Bye week: the rep plays their own average. Only strictly more points earns the Challenge badge. */
export function byeOutcome(points: number, target: number | null): "baseline" | "beaten" | "short" {
  if (target === null) return "baseline";
  return points > target ? "beaten" : "short";
}
/** Recognition only; neither badge adds points. */
export const badges = (s: { hr: number; max_day_hr: number }) => ({ hatTrick: s.max_day_hr >= 3, grandSlam: s.hr >= 4 });

/** An estimate, not a score: today's points plus every still-scheduled weekend appointment arriving. */
export const forecast = (pts: number, weekendAppts: number) => ({ low: pts, high: pts + POINTS.on * Math.max(0, weekendAppts) });

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const addDays = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const md = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${MON[(m ?? 1) - 1]} ${d}`; };
export const weekLabel = (weekStart: string) => `${md(weekStart)} – ${md(addDays(weekStart, 6))}`;
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Rep";

/**
 * Football and Baseball are two looks for the same league. Both read the same score rows, so switching can
 * never change a point, a schedule, a bye target, a final or the standings.
 */
export type Sport = "baseball" | "football";
export const SPORTS: readonly Sport[] = ["football", "baseball"];
export const isSport = (v: unknown): v is Sport => v === "football" || v === "baseball";
export type StatKey = "ab" | "onb" | "hr" | "today_pts" | "fouls" | "outs" | "lob" | "calls" | "csi" | "dave" | "scans" | "pts";
type Look = {
  name: string; columns: readonly { label: string; key: StatKey }[]; note: string; delivery: string; runners: [string, string];
  strip: readonly { label: string; key: StatKey }[]; legend: readonly { play: string; means: string; pts: string }[];
};
const pt = (i: number) => LEGEND[i]!.pts;
export const LOOKS: Record<Sport, Look> = {
  baseball: {
    name: "Baseball", delivery: "Home run!", runners: ["runner on base", "runners on base"],
    columns: [{ label: "AB", key: "ab" }, { label: "ON", key: "onb" }, { label: "HR", key: "hr" }, { label: "TODAY", key: "today_pts" }, { label: "F", key: "fouls" }, { label: "OUT", key: "outs" }, { label: "LOB", key: "lob" }, { label: "PTS", key: "pts" }],
    note: "AB confirmed appointment · ON arrived · HR delivery · F missed appointment · OUT closed lost · LOB checked in and still open",
    strip: [{ label: "Calls", key: "calls" }, { label: "CSI", key: "csi" }, { label: "D.A.V.E. handoffs", key: "dave" }, { label: "Card scans", key: "scans" }],
    legend: LEGEND,
  },
  football: {
    name: "Football", delivery: "Touchdown!", runners: ["drive still alive", "drives still alive"],
    columns: [{ label: "SNAP", key: "calls" }, { label: "1ST", key: "ab" }, { label: "RZ", key: "onb" }, { label: "TD", key: "hr" }, { label: "XP", key: "csi" }, { label: "HO", key: "dave" }, { label: "CMP", key: "scans" }, { label: "TODAY", key: "today_pts" }, { label: "PTS", key: "pts" }],
    note: "SNAP connected calls · 1ST appointment set · RZ appointment shown · TD delivery · XP qualifying CSI · HO D.A.V.E. handoff · CMP verified card scan",
    strip: [{ label: "Snaps · calls", key: "calls" }, { label: "1st downs · appts set", key: "ab" }, { label: "Red zone · appts shown", key: "onb" }, { label: "Touchdowns · deliveries", key: "hr" }, { label: "Extra points · CSI", key: "csi" }, { label: "Handoffs · D.A.V.E.", key: "dave" }, { label: "Completions · scans", key: "scans" }],
    legend: [
      { play: "Snap (SNAP)", means: "Connected call, up to 10 a day", pts: pt(0) },
      { play: "First down (1ST)", means: "Appointment set, once", pts: pt(1) },
      { play: "Red zone (RZ)", means: "Appointment shown", pts: pt(2) },
      { play: "Touchdown (TD)", means: "Delivery, manager confirmed", pts: pt(3) },
      { play: "Extra point (XP)", means: "Qualifying CSI", pts: pt(4) },
      { play: "Handoff (HO)", means: "D.A.V.E. handoff accepted, once", pts: pt(5) },
      { play: "Completion (CMP)", means: "Verified card scan, once a week", pts: pt(6) },
      { play: "Incomplete", means: "Missed appointment", pts: pt(7) },
      { play: "Drive alive", means: "Checked in, still open", pts: pt(8) },
      { play: "Turnover", means: "Closed lost", pts: pt(9) },
      { play: "D.A.V.E. chats", means: "Raw interactions", pts: pt(10) },
    ],
  },
};

/**
 * Helmets come from the owner's artwork (`assets/league/helmets.webp`, a 2×2 atlas). The four painted shells are
 * used as supplied; the other shell colours are those same tiles shifted with a display filter. The face mask
 * (grill) is tinted separately through `helmet-grills.webp`, cut from the same artwork.
 */
export type Shell = { key: string; name: string; tile: 0 | 1 | 2 | 3; color: string; filter?: string };
export const SHELLS: readonly Shell[] = [
  { key: "crimson", name: "Crimson", tile: 0, color: "#a3122b" }, { key: "blue", name: "Blue", tile: 1, color: "#1b3fc4" },
  { key: "gold", name: "Gold", tile: 2, color: "#b98a12" }, { key: "emerald", name: "Emerald", tile: 3, color: "#0f8a3c" },
  { key: "orange", name: "Orange", tile: 2, color: "#d2560f", filter: "hue-rotate(-22deg) saturate(1.5)" },
  { key: "purple", name: "Purple", tile: 1, color: "#6a24b8", filter: "hue-rotate(42deg)" },
  { key: "teal", name: "Teal", tile: 3, color: "#0c8a8a", filter: "hue-rotate(48deg)" },
  { key: "black", name: "Black", tile: 1, color: "#1c1f26", filter: "saturate(0) brightness(0.5) contrast(1.35)" },
  { key: "white", name: "White", tile: 1, color: "#8c95a3", filter: "saturate(0) brightness(1.9) contrast(0.85)" },
];
export type Grill = { key: string; name: string; color: string };
export const GRILLS: readonly Grill[] = [
  { key: "steel", name: "Steel", color: "#b9bec6" }, { key: "black", name: "Black", color: "#30333a" }, { key: "white", name: "White", color: "#ffffff" },
  { key: "gold", name: "Gold", color: "#f2b632" }, { key: "red", name: "Red", color: "#e0222f" }, { key: "blue", name: "Blue", color: "#2f6bff" },
];
/** `logo` is a short-lived display link to the person's own uploaded logo; `logoPath` is where it is kept. */
export type HelmetPick = { shell: string; grill: string; logo?: string; logoPath?: string };
export type HelmetPicks = Record<string, HelmetPick | undefined>;
export type Team = { shell: Shell; grill: Grill; picked: boolean; logo?: string };
const hash = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const AUTO = 4; // only the four painted shells are handed out automatically
/**
 * A rep's own choice always wins. Without one, their id picks one of the four painted helmets, stable from league
 * data; an automatic helmet that would match the opponent's moves to the next colour. Unknown saved keys count as no choice.
 */
export function jerseys(home: string, away: string | null, picks: HelmetPicks = {}): [Team, Team] {
  const chosen = (id: string | null): Team | null => {
    const p = id ? picks[id] : undefined; const shell = p && SHELLS.find((x) => x.key === p.shell);
    return shell ? { shell, grill: GRILLS.find((x) => x.key === p.grill) ?? GRILLS[0]!, picked: true, ...(p.logo ? { logo: p.logo } : {}) } : null;
  };
  const auto = (i: number): Team => ({ shell: SHELLS[i % AUTO]!, grill: GRILLS[0]!, picked: false });
  const a = chosen(home), b = chosen(away);
  let ai = hash(home) % AUTO, bi = away ? hash(away) % AUTO : (ai + 1) % AUTO;
  if (!a && b && SHELLS[ai]!.key === b.shell.key) ai = (ai + 1) % AUTO;
  const first = a ?? auto(ai);
  if (!b && SHELLS[bi]!.key === first.shell.key) bi = (bi + 1) % AUTO;
  return [first, b ?? auto(bi)];
}

/** What the game page reads from its address: a week, one game, and how the manager's list is ordered. */
export type LeagueSearch = { week?: string; game?: string; sort?: "close" };
/**
 * A manager looking at the salesperson's page who has no game of their own sees their saved helmet on the rep
 * they are looking at, so they can check their own choice. Display only: the rep's saved helmet is untouched.
 */
export function previewPicks(picks: HelmetPicks, me: string, focus: string | null, lineup: readonly string[]): HelmetPicks {
  const mine = picks[me];
  return focus && focus !== me && mine && !lineup.includes(me) ? { ...picks, [focus]: mine } : picks;
}
/** Uploaded logos are redrawn to a small square-bounded PNG before they are stored. */
export const LOGO_MAX_PX = 256;
export const LOGO_MAX_SOURCE_BYTES = 8 * 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export function logoProblem(file: { type: string; size: number }): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return "Use a PNG, JPG or WebP picture for the logo.";
  if (file.size > LOGO_MAX_SOURCE_BYTES) return "That picture is too large. Use one under 8 MB.";
  return null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Shape only. Whether the week and game are real and visible is decided by `league_board` for the signed-in person. */
export function leagueSearch(s: Record<string, unknown>): LeagueSearch {
  const week = s["week"], game = s["game"];
  return {
    ...(typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week) ? { week } : {}),
    // A game that was asked for but is not a real id still counts as asked for, so the page says it is unavailable.
    ...(game === undefined || game === "" ? {} : { game: typeof game === "string" && UUID.test(game) ? game : "unavailable" }),
    ...(s["sort"] === "close" ? { sort: "close" as const } : {}),
  };
}

/** Where a head-to-head game stands, from its two verified scores. */
export type GameStanding = { final: boolean; margin: number; leader: "home" | "away" | null };
export const gameStanding = (home: number, away: number, final: boolean): GameStanding => ({ final, margin: Math.abs(home - away), leader: home === away ? null : home > away ? "home" : "away" });
export function standingText(g: GameStanding, home: string, away: string, tiedAt: number): string {
  const who = g.leader === "home" ? firstName(home) : firstName(away);
  if (g.final) return g.leader ? `Final · ${who} won by ${g.margin}` : `Final · Tie at ${tiedAt}`;
  return g.leader ? `${who} leads by ${g.margin}` : `Tied at ${tiedAt}`;
}
/** Closest games first for a manager's comparison; a bye has no opponent, so it always goes last. Schedule order breaks ties. */
export function closestFirst<T extends { margin: number | null }>(games: readonly T[]): T[] {
  return games.map((g, i) => ({ g, i })).sort((a, b) => (a.g.margin === null ? 1 : 0) - (b.g.margin === null ? 1 : 0) || (a.g.margin ?? 0) - (b.g.margin ?? 0) || a.i - b.i).map((x) => x.g);
}
/** Plain names for every stat, so a side-by-side comparison reads the same in either look. */
export const STAT_NAMES: Record<StatKey, string> = {
  calls: "Connected calls", ab: "Appointments set", onb: "Appointments shown", hr: "Deliveries", csi: "Qualifying CSI", dave: "D.A.V.E. handoffs",
  scans: "Verified card scans", fouls: "Missed appointments", outs: "Closed lost", lob: "Checked in, still open", today_pts: "Points today", pts: "Total points",
};
export const COMPARE_ORDER: readonly StatKey[] = ["pts", "today_pts", "calls", "ab", "onb", "hr", "csi", "dave", "scans", "fouls", "lob", "outs"];
