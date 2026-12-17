import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { LeagueBoard, LeagueScore } from "@/lib/league/queries";
import { leagueSportMock } from "./league-sport-mock";

const api = vi.hoisted(() => ({ board: null as unknown, calls: [] as (string | null)[], finalize: vi.fn(), record: vi.fn(), voidEntry: vi.fn() }));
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
  leagueBoardQuery: (d: string, w: string | null = null) => ({ queryKey: ["league-board", d, w], queryFn: async () => { api.calls.push(w); return api.board; } }),
  finalizeLeagueWeek: api.finalize, recordLeagueEntry: api.record, voidLeagueEntry: api.voidEntry,
  leaguePendingQuery: (d: string, w: string) => ({ queryKey: ["league-pending", d, w], queryFn: async () => [] }), confirmLeaguePlay: vi.fn(),
}));
vi.mock("@/lib/league/sport", async () => (await import("./league-sport-mock")).leagueSportModule);
import { MatchupCard } from "@/components/league/MatchupCard";
import { Ballpark } from "@/components/league/Ballpark";
import { LOOKS, jerseys } from "@/lib/league/rules";
import { sanitize } from "@/lib/ui-prefs";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const s = (user_id: string, over: Partial<LeagueScore> = {}): LeagueScore => ({ user_id, ab: 0, onb: 0, hr: 0, fouls: 0, outs: 0, lob: 0, calls: 0, csi: 0, dave: 0, scans: 0, today_pts: 0, pts: 0, max_day_hr: 0, sat_appts: 0, weekend_appts: 0, ...over });
const board: LeagueBoard = {
  week_start: "2026-12-14", current_week: "2026-12-14", today: "2026-12-16", status: "open", is_manager: false, me: "ana", eligible: 2, can_finalize: false,
  matchups: [{ id: "g1", home_user: "ana", away_user: "ben", home_points: null, away_points: null, bye_target: null, bye_beaten: null }],
  scores: [s("ana", { calls: 6, ab: 2, onb: 1, hr: 1, csi: 1, dave: 1, scans: 2, pts: 58, today_pts: 25, weekend_appts: 2, lob: 1 }), s("ben", { ab: 1, pts: 3 })],
  entries: [], standings: [{ user_id: "ana", w: 2, l: 0, t: 1, challenges: 0 }, { user_id: "ben", w: 1, l: 2, t: 0, challenges: 0 }], names: { ana: "Ana Lopez", ben: "Ben Carter" }, weeks: [{ week_start: "2026-12-14", status: "open" }],
};
const back = { to: "/d/$dealershipId", label: "Back to Sales Tower" } as const;
const mount = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const ptsOf = (rowName: RegExp) => { const cells = within(within(screen.getByRole("region", { name: "Line score" })).getByRole("row", { name: rowName })).getAllByRole("cell"); return cells[cells.length - 1]!.textContent; };
const standings = () => within(screen.getByRole("region", { name: "League standings" })).getAllByRole("row").map((r) => r.textContent);
afterEach(() => { cleanup(); vi.clearAllMocks(); api.calls = []; leagueSportMock.reset(); });

describe("manager-locked Football / Baseball game", () => {
  it("lets a manager switch both ways on the same data without changing a point, the standings or the forecast", async () => {
    api.board = { ...board, is_manager: true }; mount(<Ballpark dealershipId={A} back={back} />);
    await screen.findByRole("region", { name: "Line score" });
    expect(screen.getByRole("heading", { name: "Baseball Sales League" })).toBeInTheDocument();
    const before = { ana: ptsOf(/Ana Lopez/), ben: ptsOf(/Ben Carter/), table: standings(), forecast: within(screen.getByRole("region", { name: "Weekend forecast" })).getByText("58 – 72 pts").textContent };
    expect(before.ana).toBe("58");
    expect(screen.getByRole("list", { name: "This week's lineup" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Football" }));
    expect(screen.getByRole("heading", { name: "Football Sales League" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Football" })).toBeChecked();
    expect(leagueSportMock.set).toHaveBeenLastCalledWith({ dealershipId: A, week: null, sport: "football" });
    expect(within(screen.getByRole("region", { name: "Line score" })).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Rep", "SNAP", "1ST", "RZ", "TD", "XP", "HO", "CMP", "TODAY", "PTS"]);
    expect(within(screen.getByRole("region", { name: "Line score" })).getByRole("row", { name: /Ana Lopez/ })).toHaveTextContent("Ana Lopez62111122558");
    expect(screen.getByRole("link", { name: /Game 1: Ana Lopez 58, Ben Carter 3.*Open this game/ })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "This week's lineup" })).not.toBeInTheDocument();
    expect({ ana: ptsOf(/Ana Lopez/), ben: ptsOf(/Ben Carter/), table: standings(), forecast: within(screen.getByRole("region", { name: "Weekend forecast" })).getByText("58 – 72 pts").textContent }).toEqual(before);
    expect(within(screen.getByRole("region", { name: "Scoring legend" })).getByText("Touchdown (TD)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Baseball" }));
    expect(screen.getByRole("heading", { name: "Baseball Sales League" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Line score" })).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Rep", "AB", "ON", "HR", "TODAY", "F", "OUT", "LOB", "PTS"]);
    expect({ ana: ptsOf(/Ana Lopez/), ben: ptsOf(/Ben Carter/), table: standings(), forecast: within(screen.getByRole("region", { name: "Weekend forecast" })).getByText("58 – 72 pts").textContent }).toEqual(before);
    expect(new Set(api.calls)).toEqual(new Set([null]));
    expect(api.finalize).not.toHaveBeenCalled(); expect(api.record).not.toHaveBeenCalled(); expect(api.voidEntry).not.toHaveBeenCalled();
  });

  it("works from the keyboard and keeps one tab stop", async () => {
    api.board = { ...board, is_manager: true }; mount(<Ballpark dealershipId={A} back={back} />);
    const group = await screen.findByRole("radiogroup", { name: "Manager game lock" });
    expect(screen.getByRole("radio", { name: "Baseball" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Football" })).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(screen.getByRole("radio", { name: "Football" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Football" })).toHaveFocus();
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(screen.getByRole("radio", { name: "Baseball" })).toBeChecked();
  });

  it("keeps the manager choice after a reload, per dealership, and shows it on the My Matchup card", async () => {
    api.board = { ...board, is_manager: true }; const first = mount(<Ballpark dealershipId={A} back={back} />);
    fireEvent.click(await screen.findByRole("radio", { name: "Football" }));
    first.unmount();
    mount(<Ballpark dealershipId={A} back={back} />);
    expect(await screen.findByRole("heading", { name: "Football Sales League" })).toBeInTheDocument();
    cleanup();
    api.board = board;
    mount(<><MatchupCard dealershipId={A} who="ana" scope="d" /><MatchupCard dealershipId={B} who="ana" scope="d" /></>);
    await waitFor(() => expect(screen.getAllByRole("link", { name: /My Matchup\. View My Matchup/ })).toHaveLength(2));
    const cards = screen.getAllByRole("link", { name: /My Matchup\. View My Matchup/ });
    await within(cards[0]!).findByRole("img", { name: "Ana Lopez 58, Ben Carter 3" });
    expect(cards[0]!.querySelectorAll('.fb-helmet[data-kind="football"]')).toHaveLength(2);
    expect(await within(cards[1]!).findByRole("img", { name: "Ana Lopez 58, Ben Carter 3" })).toBeInTheDocument();
    expect(cards[1]!.querySelectorAll(".bb-helmet")).toHaveLength(2);
  });

  it("shows a salesperson the manager's game but no way to rotate it", async () => {
    leagueSportMock.choices[`${A}:current`] = "football";
    api.board = board; mount(<Ballpark dealershipId={A} back={back} />);
    expect(await screen.findByRole("heading", { name: "Football Sales League" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByText("Football · Manager locked")).toBeInTheDocument();
    expect(leagueSportMock.set).not.toHaveBeenCalled();
  });

  it("does not offer a switch for a finalized game or in the manager's salesperson preview", async () => {
    leagueSportMock.choices[`${A}:current`] = "football";
    api.board = { ...board, is_manager: true, status: "final" as const };
    const first = mount(<Ballpark dealershipId={A} back={back} />);
    await screen.findByRole("heading", { name: "Football Sales League" });
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    first.unmount();
    api.board = { ...board, is_manager: true };
    mount(<Ballpark dealershipId={A} back={back} scope="c" repView />);
    await screen.findByRole("heading", { name: "Football Sales League" });
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getAllByText("Football · Manager locked").length).toBeGreaterThan(0);
  });

  it("shows the bye as the same Saturday Challenge in football", async () => {
    leagueSportMock.choices[`${A}:current`] = "football";
    api.board = { ...board, matchups: [{ ...board.matchups[0]!, away_user: null, bye_target: 58 }], scores: [board.scores[0]!] };
    mount(<MatchupCard dealershipId={A} who="ana" scope="c" />);
    expect(await screen.findByRole("img", { name: "Ana Lopez 58. Saturday Challenge · beat 58" })).toBeInTheDocument();
  });
});

describe("one scoring system, two looks", () => {
  it("uses identical point values in both legends and reads the same score fields", () => {
    expect(LOOKS.football.legend.map((l) => l.pts)).toEqual(LOOKS.baseball.legend.map((l) => l.pts));
    for (const look of [LOOKS.football, LOOKS.baseball]) expect(look.columns.at(-1)).toEqual({ label: "PTS", key: "pts" });
  });
  it("gives opponents different colours and each rep a stable one", () => {
    const [a, b] = jerseys("ana", "ben"); expect(a).not.toBe(b); expect(jerseys("ana", "ben")).toEqual([a, b]);
    const [x, y] = jerseys("same", "same"); expect(x).not.toBe(y);
  });
  it("keeps only valid legacy personal looks in the preference sanitizer", () => {
    expect(sanitize({ leagueSport: { [A]: "football", [B]: "cricket", "not-an-id": "baseball" } })).toEqual({ leagueSport: { [A]: "football" } });
    expect(sanitize({ leagueSport: "football" })).toEqual({});
  });
});
