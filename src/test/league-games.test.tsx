import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { LeagueBoard, LeagueScore } from "@/lib/league/queries";
import { leagueSportMock } from "./league-sport-mock";

const api = vi.hoisted(() => ({ board: null as unknown, fail: false, asked: [] as (string | null)[] }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, params, search, children, ...rest }: { to: string; params: Record<string, string>; search?: Record<string, string>; children: ReactNode }) => {
    const query = new URLSearchParams(search ?? {}).toString();
    return <a href={Object.entries(params).reduce((p, [k, v]) => p.replace(`$${k}`, v), to) + (query ? `?${query}` : "")} {...rest}>{children}</a>;
  },
}));
const locker = vi.hoisted(() => ({ picks: {} as Record<string, { shell: string; grill: string }>, save: vi.fn(async () => {}), schedule: [] as unknown[] }));
vi.mock("@/lib/league/locker", () => ({
  useHelmetPicks: () => locker.picks, useSaveHelmet: () => locker.save,
  leagueScheduleQuery: (d: string, w: string | null) => ({ queryKey: ["league-schedule", d, w], queryFn: async () => locker.schedule }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/league/queries", () => ({
  leagueBoardQuery: (d: string, w: string | null = null) => ({ queryKey: ["league-board", d, w], queryFn: async () => { api.asked.push(w); if (api.fail) throw new Error("Invalid league week"); return api.board; } }),
  finalizeLeagueWeek: vi.fn(), recordLeagueEntry: vi.fn(), voidLeagueEntry: vi.fn(),
  leaguePendingQuery: (d: string, w: string) => ({ queryKey: ["league-pending", d, w], queryFn: async () => [] }), confirmLeaguePlay: vi.fn(),
}));
vi.mock("@/lib/league/sport", async () => (await import("./league-sport-mock")).leagueSportModule);
import { Ballpark } from "@/components/league/Ballpark";
import { closestFirst, gameStanding, leagueSearch, standingText, type LeagueSearch } from "@/lib/league/rules";

const s = (user_id: string, over: Partial<LeagueScore> = {}): LeagueScore => ({ user_id, ab: 0, onb: 0, hr: 0, fouls: 0, outs: 0, lob: 0, calls: 0, csi: 0, dave: 0, scans: 0, today_pts: 0, pts: 0, max_day_hr: 0, sat_appts: 0, weekend_appts: 0, ...over });
const names = { ana: "Ana Lopez", ben: "Ben Carter", cy: "Cy Young", di: "Di Marsh", eli: "Eli Stone" };
const g = (id: string, home_user: string, away_user: string | null, bye_target: number | null = null) => ({ id, home_user, away_user, home_points: null, away_points: null, bye_target, bye_beaten: null });
const manager: LeagueBoard = {
  week_start: "2026-12-14", current_week: "2026-12-14", today: "2026-12-16", status: "open", is_manager: true, me: "boss", eligible: 5, can_finalize: false,
  matchups: [g("g1", "ana", "ben"), g("g2", "cy", "di"), g("g3", "eli", null, 20)],
  scores: [s("ana", { ab: 2, onb: 1, hr: 1, pts: 38, calls: 4, sat_appts: 2, weekend_appts: 3 }), s("ben", { ab: 1, pts: 3 }), s("cy", { calls: 9, scans: 1, pts: 11 }), s("di", { csi: 2, pts: 10 }), s("eli", { pts: 21 })],
  entries: [], standings: [], names, weeks: [{ week_start: "2026-12-14", status: "open" }, { week_start: "2026-12-07", status: "final" }],
};
const back = { to: "/d/$dealershipId", label: "Back to Sales Tower" } as const;
const moved: LeagueSearch[] = [];
const open = (search: LeagueSearch) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Ballpark dealershipId="store-1" back={back} search={search} onSearch={(next) => moved.push(next)} /></QueryClientProvider>);
afterEach(() => { cleanup(); api.fail = false; api.asked = []; moved.length = 0; leagueSportMock.reset(); });

describe("manager's game list", () => {
  it("makes every game a real link carrying its stable id, with margin and status from the verified scores", async () => {
    api.board = manager; open({});
    const list = await screen.findByRole("region", { name: "This week's games" });
    const links = within(list).getAllByRole("link", { name: /Open this game/ });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/d/store-1/league?game=g1", "/d/store-1/league?game=g2", "/d/store-1/league?game=g3"]);
    expect(links[0]).toHaveAccessibleName("Game 1: Ana Lopez 38, Ben Carter 3. Ana leads by 35. Open this game");
    expect(within(links[0]!).getByText("Margin 35")).toBeInTheDocument();
    expect(within(links[1]!).getByText("Cy leads by 1")).toBeInTheDocument();
    expect(links[2]).toHaveAccessibleName("Saturday Challenge: Eli Stone 21. Target 20 beaten · Challenge badge. Open this game");
    expect(within(links[2]!).queryByText(/^Margin/)).not.toBeInTheDocument();
  });
  it("orders closest first on request, keeps each game's own number, and keeps week and order in every link", async () => {
    api.board = { ...manager, week_start: "2026-12-07", status: "final", matchups: [{ ...g("g1", "ana", "ben"), home_points: 38, away_points: 3 }, { ...g("g2", "cy", "di"), home_points: 10, away_points: 10 }, { ...g("g3", "eli", null, 20), home_points: 20, bye_beaten: false }] };
    open({ week: "2026-12-07", sort: "close" });
    const links = within(await screen.findByRole("region", { name: "This week's games" })).getAllByRole("link", { name: /Open this game/ });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/d/store-1/league?week=2026-12-07&sort=close&game=g2", "/d/store-1/league?week=2026-12-07&sort=close&game=g1", "/d/store-1/league?week=2026-12-07&sort=close&game=g3"]);
    expect(links[0]).toHaveAccessibleName("Game 2: Cy Young 10, Di Marsh 10. Final · Tie at 10. Open this game");
    expect(links[1]).toHaveAccessibleName("Game 1: Ana Lopez 38, Ben Carter 3. Final · Ana won by 35. Open this game");
    expect(links[2]).toHaveAccessibleName("Saturday Challenge: Eli Stone 20. Target 20 not beaten. Open this game");
    expect(screen.getByRole("button", { name: "Closest first" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Schedule order" }));
    expect(moved).toEqual([{ week: "2026-12-07" }]);
    expect(api.asked).toEqual(["2026-12-07"]);
  });
  it("gives a rep no game list or ordering, only their own game as before", async () => {
    api.board = { ...manager, is_manager: false, me: "ana", matchups: [manager.matchups[0]!], scores: manager.scores.slice(0, 2) }; open({});
    await screen.findByRole("region", { name: "Line score" });
    expect(screen.queryByRole("region", { name: "This week's games" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open this game/ })).not.toBeInTheDocument();
  });
});

describe("one game", () => {
  it("shows only that game, with both reps, its score, status, line score and side-by-side counts", async () => {
    api.board = manager; open({ game: "g1" });
    expect(await screen.findByRole("heading", { name: "Game 1: Ana Lopez vs Ben Carter" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Game summary" })).getByRole("status")).toHaveTextContent("Ana leads by 35");
    const board = screen.getByRole("region", { name: "Line score" });
    expect(within(board).getByRole("row", { name: /Ana Lopez/ })).toHaveTextContent("38");
    expect(within(board).queryByRole("row", { name: /Cy Young|Di Marsh|Eli Stone/ })).not.toBeInTheDocument();
    const side = screen.getByRole("region", { name: "Side by side" });
    expect(within(side).getByRole("row", { name: /Connected calls/ })).toHaveTextContent("Connected calls40");
    expect(within(side).getByRole("row", { name: /Total points/ })).toHaveTextContent("383");
    expect(within(screen.getByRole("region", { name: "Weekend forecast" })).getByText("38 – 59 pts")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Saturday pipeline" })).getByText("2 Saturday · 0 still open")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Manager's desk" })).not.toBeInTheDocument();
  });
  it("shows a different game's own numbers and returns to the same week and order", async () => {
    api.board = manager; open({ game: "g2", sort: "close" });
    expect(await screen.findByRole("heading", { name: "Game 2: Cy Young vs Di Marsh" })).toBeInTheDocument();
    const side = screen.getByRole("region", { name: "Side by side" });
    expect(within(side).getByRole("row", { name: /Connected calls/ })).toHaveTextContent("Connected calls90");
    expect(within(side).getByRole("row", { name: /Qualifying CSI/ })).toHaveTextContent("Qualifying CSI02");
    expect(within(side).queryByText("38")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to All Matchups" })).toHaveAttribute("href", "/d/store-1/league?sort=close");
  });
  it("shows the completed result of a finalized game from its frozen points, with no forecast", async () => {
    api.board = { ...manager, week_start: "2026-12-07", status: "final", matchups: [{ ...g("g1", "ana", "ben"), home_points: 40, away_points: 3 }] };
    open({ week: "2026-12-07", game: "g1" });
    expect(await screen.findByText("Final · Ana won by 37")).toBeInTheDocument();
    expect(screen.getByText("This game is final. Its scores are locked.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Weekend forecast" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Side by side" })).queryByRole("row", { name: /Points today/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to All Matchups" })).toHaveAttribute("href", "/d/store-1/league?week=2026-12-07");
  });
  it("explains the Saturday Challenge for a bye: points, own-average target, strictly more to earn the badge", async () => {
    api.board = { ...manager, scores: [s("eli", { pts: 20 })] }; open({ game: "g3" });
    const panel = await screen.findByRole("region", { name: "Saturday Challenge" });
    expect(within(panel).getByText("More than 20")).toBeInTheDocument();
    expect(within(panel).getByText("Needs more than 20")).toBeInTheDocument();
    expect(panel).toHaveTextContent("A bye week is never a win, loss or tie");
    expect(screen.getByRole("region", { name: "Activity breakdown" })).toBeInTheDocument();
  });
  it.each([["an unknown or other-store id", "nope"], ["a game from another week", "old-game"]])("shows a safe unavailable state for %s", async (_what, game) => {
    api.board = manager; open({ game });
    expect(await screen.findByRole("heading", { name: "That game isn't available" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Line score" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Ana Lopez|Cy Young/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to this week's matchups" })).toHaveAttribute("href", "/d/store-1/league");
  });
  it("refuses a rep another pair's game, because the board they are sent holds only their own", async () => {
    api.board = { ...manager, is_manager: false, me: "ana", matchups: [manager.matchups[0]!], scores: manager.scores.slice(0, 2) };
    const first = open({ game: "g2" });
    expect(await screen.findByRole("heading", { name: "That game isn't available" })).toBeInTheDocument();
    expect(screen.queryByText(/Cy Young|Di Marsh/)).not.toBeInTheDocument();
    first.unmount();
    open({ game: "g1" });
    expect(await screen.findByRole("heading", { name: "Game 1: Ana Lopez vs Ben Carter" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to My Matchup" })).toBeInTheDocument();
  });
  it("shows the unavailable state when the database refuses the requested week", async () => {
    api.fail = true; open({ week: "2031-01-06", game: "g1" });
    expect(await screen.findByRole("heading", { name: "That game isn't available" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to All Matchups" })).toHaveAttribute("href", "/d/store-1/league");
  });
});

describe("address and comparison rules", () => {
  it("accepts only a well-formed week, game id and order from the address", () => {
    const id = "0b6f4e0a-1111-4222-8333-444455556666";
    expect(leagueSearch({ week: "2026-12-07", game: id, sort: "close" })).toEqual({ week: "2026-12-07", game: id, sort: "close" });
    expect(leagueSearch({ week: "next", sort: "x", extra: 1 })).toEqual({});
    // A malformed game is never passed on, but still leads to the unavailable state rather than the list.
    expect(leagueSearch({ game: "1 or 1=1", week: ["2026-12-07"] })).toEqual({ game: "unavailable" });
    expect(leagueSearch({ game: 5 })).toEqual({ game: "unavailable" });
  });
  it("ranks by margin with byes last, and words live and final results", () => {
    expect(closestFirst([{ id: "a", margin: 9 }, { id: "bye", margin: null }, { id: "b", margin: 0 }, { id: "c", margin: 9 }]).map((x) => x.id)).toEqual(["b", "a", "c", "bye"]);
    expect(standingText(gameStanding(3, 10, false), "Ana Lopez", "Ben Carter", 3)).toBe("Ben leads by 7");
    expect(standingText(gameStanding(4, 4, false), "Ana", "Ben", 4)).toBe("Tied at 4");
    expect(standingText(gameStanding(4, 4, true), "Ana", "Ben", 4)).toBe("Final · Tie at 4");
  });
});
