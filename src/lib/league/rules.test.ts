import { describe, expect, it } from "vitest";
import { POINTS, badges, byeOf, byeOutcome, fmtPct, forecast, pairings, sortStandings, weekLabel, winPct } from "./rules";

const reps = (n: number) => Array.from({ length: n }, (_, i) => `r${i + 1}`);
const key = (a: string, b: string) => [a, b].sort().join("|");

describe("weekly round robin", () => {
  it.each([[5, 2], [7, 3]])("%i reps play %i games with one rotating bye each week", (n, games) => {
    const roster = reps(n); const met = new Map<string, number>(); const byes: string[] = [];
    for (let round = 0; round < n; round++) {
      const week = pairings(roster, round);
      expect(week.filter((p) => p.away !== null)).toHaveLength(games);
      expect(week.filter((p) => p.away === null)).toHaveLength(1);
      // One matchup per rep each week.
      const seen = week.flatMap((p) => (p.away ? [p.home, p.away] : [p.home]));
      expect(new Set(seen).size).toBe(n);
      byes.push(byeOf(roster, round)!);
      for (const p of week) if (p.away) met.set(key(p.home, p.away), (met.get(key(p.home, p.away)) ?? 0) + 1);
    }
    // No repeat bye inside a stable roster's rotation, and everybody meets everybody exactly once.
    expect(new Set(byes).size).toBe(n);
    expect(met.size).toBe((n * (n - 1)) / 2);
    expect([...met.values()].every((c) => c === 1)).toBe(true);
  });
  it("carries the rotation on without resetting (quarter boundaries included)", () => {
    const roster = reps(5);
    expect(pairings(roster, 13)).toEqual(pairings(roster, 13 % 5));
    expect(Array.from({ length: 15 }, (_, r) => byeOf(roster, r))).toEqual([...roster, ...roster, ...roster]);
  });
  it("is deterministic and has no bye for an even roster", () => {
    expect(pairings(reps(6), 4)).toEqual(pairings(reps(6), 4));
    for (let r = 0; r < 5; r++) expect(pairings(reps(6), r).every((p) => p.away !== null)).toBe(true);
    expect(pairings(reps(4), 0)).toEqual([{ home: "r1", away: "r4" }, { home: "r2", away: "r3" }]);
  });
  it("schedules nothing for zero or one rep", () => {
    expect(pairings([], 0)).toEqual([]); expect(pairings(["r1"], 3)).toEqual([]);
  });
});

describe("standings", () => {
  it("gives half credit for ties and handles different numbers of games", () => {
    expect(winPct(2, 1, 1)).toBeCloseTo(0.625); expect(winPct(0, 0, 2)).toBe(0.5); expect(winPct(0, 0, 0)).toBeNull();
    expect(fmtPct(winPct(3, 0, 0))).toBe("1.000"); expect(fmtPct(winPct(2, 1, 1))).toBe(".625"); expect(fmtPct(null)).toBe("—");
    const rows = [
      { user_id: "bye-only", w: 0, l: 0, t: 0, challenges: 1 },
      { user_id: "a", w: 2, l: 2, t: 0, challenges: 0 },
      { user_id: "b", w: 2, l: 1, t: 0, challenges: 0 },
      { user_id: "c", w: 1, l: 0, t: 1, challenges: 0 },
    ];
    expect(sortStandings(rows, (id) => id).map((r) => r.user_id)).toEqual(["c", "b", "a", "bye-only"]);
  });
  it("never counts a bye as a win, loss or tie; the badge needs strictly more than the average", () => {
    expect(byeOutcome(40, null)).toBe("baseline");
    expect(byeOutcome(40, 40)).toBe("short"); expect(byeOutcome(41, 40)).toBe("beaten"); expect(byeOutcome(39.9, 40)).toBe("short");
  });
});

describe("scoring values and recognition", () => {
  it("uses the owner's point values", () => {
    expect(POINTS).toEqual({ call: 1, callDailyMax: 10, ab: 3, on: 7, hr: 25, csi: 5, dave: 5, scan: 2 });
  });
  it("awards Hat Trick for 3 same-day deliveries and Grand Slam for 4 in the week, with no bonus points", () => {
    expect(badges({ hr: 3, max_day_hr: 3 })).toEqual({ hatTrick: true, grandSlam: false });
    expect(badges({ hr: 4, max_day_hr: 2 })).toEqual({ hatTrick: false, grandSlam: true });
    expect(badges({ hr: 2, max_day_hr: 2 })).toEqual({ hatTrick: false, grandSlam: false });
  });
  it("forecasts only from scheduled weekend appointments", () => {
    expect(forecast(30, 2)).toEqual({ low: 30, high: 44 }); expect(forecast(30, 0)).toEqual({ low: 30, high: 30 });
  });
  it("labels a Monday–Sunday week", () => { expect(weekLabel("2026-12-14")).toBe("Dec 14 – Dec 20"); expect(weekLabel("2026-12-28")).toBe("Dec 28 – Jan 3"); });
});
