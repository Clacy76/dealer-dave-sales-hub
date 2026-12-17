import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { LeagueBoard, LeagueScore } from "@/lib/league/queries";
import { leagueSportMock } from "./league-sport-mock";

const api = vi.hoisted(() => ({ board: null as unknown, finalize: vi.fn(), record: vi.fn(), voidEntry: vi.fn() }));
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
  leagueBoardQuery: (d: string, w: string | null = null) => ({ queryKey: ["league-board", d, w], queryFn: async () => api.board }),
  finalizeLeagueWeek: api.finalize, recordLeagueEntry: api.record, voidLeagueEntry: api.voidEntry,
  leaguePendingQuery: (d: string, w: string) => ({ queryKey: ["league-pending", d, w], queryFn: async () => [] }), confirmLeaguePlay: vi.fn(),
}));
vi.mock("@/lib/league/sport", async () => (await import("./league-sport-mock")).leagueSportModule);
import { MatchupCard } from "@/components/league/MatchupCard";
import { Ballpark } from "@/components/league/Ballpark";
import { managementPath, salespersonPath } from "@/lib/workspace-viewpoint";
import { toast } from "sonner";

const s = (user_id: string, over: Partial<LeagueScore> = {}): LeagueScore => ({ user_id, ab: 0, onb: 0, hr: 0, fouls: 0, outs: 0, lob: 0, calls: 0, csi: 0, dave: 0, scans: 0, today_pts: 0, pts: 0, max_day_hr: 0, sat_appts: 0, weekend_appts: 0, ...over });
const names = { ana: "Ana Lopez", ben: "Ben Carter", cy: "Cy Young", di: "Di Marsh", eli: "Eli Stone" };
const base: LeagueBoard = {
  week_start: "2026-12-14", current_week: "2026-12-14", today: "2026-12-16", status: "open", is_manager: false, me: "ana", eligible: 5, can_finalize: false,
  matchups: [{ id: "g1", home_user: "ana", away_user: "ben", home_points: null, away_points: null, bye_target: null, bye_beaten: null }],
  scores: [s("ana", { ab: 2, onb: 1, hr: 1, pts: 38, today_pts: 25, lob: 1, sat_appts: 2, weekend_appts: 3, calls: 4 }), s("ben", { ab: 1, pts: 3 })],
  entries: [], standings: [{ user_id: "ana", w: 2, l: 0, t: 1, challenges: 0 }, { user_id: "ben", w: 1, l: 2, t: 0, challenges: 1 }], names, weeks: [{ week_start: "2026-12-14", status: "open" }],
};
const manager: LeagueBoard = { ...base, is_manager: true, me: "boss",
  matchups: [...base.matchups, { id: "g2", home_user: "cy", away_user: "di", home_points: null, away_points: null, bye_target: null, bye_beaten: null }, { id: "g3", home_user: "eli", away_user: null, home_points: null, away_points: null, bye_target: 20, bye_beaten: null }],
  scores: [...base.scores, s("cy", { hr: 4, max_day_hr: 3, pts: 100 }), s("di"), s("eli", { pts: 21 })] };
const mount = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
afterEach(() => { cleanup(); vi.clearAllMocks(); leagueSportMock.reset(); });

describe("Sales Tower My Matchup card", () => {
  it("shows the rep, the opponent and the weekly score, and the whole card opens the dealership's game page", async () => {
    api.board = base; mount(<MatchupCard dealershipId="store-1" who="ana" scope="d" />);
    const card = await screen.findByRole("link", { name: /My Matchup\. View My Matchup/ });
    expect(card).toHaveAttribute("href", "/d/store-1/league");
    expect(within(card).getByText("Ana")).toBeInTheDocument(); expect(within(card).getByText("38")).toBeInTheDocument();
    expect(within(card).getByText("Ben")).toBeInTheDocument(); expect(within(card).getByText("3")).toBeInTheDocument();
    expect(within(card).getByText("Dec 14 – Dec 20")).toBeInTheDocument();
  });
  it("uses the salesperson address in salesperson view", async () => {
    api.board = base; mount(<MatchupCard dealershipId="store-1" who="ana" scope="c" />);
    expect(await screen.findByRole("link", { name: /View My Matchup/ })).toHaveAttribute("href", "/c/store-1/league");
  });
  it("shows the Saturday Challenge with current points and the personal target on a bye", async () => {
    api.board = { ...manager, is_manager: false, me: "eli", matchups: [manager.matchups[2]!], scores: [s("eli", { pts: 20 })] };
    mount(<MatchupCard dealershipId="store-1" who="eli" scope="c" />);
    expect(await screen.findByRole("link", { name: /View My Matchup/ })).toHaveTextContent("Saturday Challenge");
    expect(screen.getByRole("img", { name: "Eli Stone 20. Saturday Challenge · beat 20" })).toBeInTheDocument();
    // Equal to the average is not enough: the target is still open.
    expect(screen.getByText("Personal target: more than 20")).toBeInTheDocument();
  });
  it("shows a first-week baseline when the rep on a bye has no history", async () => {
    api.board = { ...base, me: "eli", matchups: [{ ...manager.matchups[2]!, bye_target: null }], scores: [s("eli", { pts: 9 })] };
    mount(<MatchupCard dealershipId="store-1" who="eli" scope="c" />);
    expect(await screen.findByText("First week — setting your baseline")).toBeInTheDocument();
  });
  it("gives a manager outside the lineup the week's games, and an honest empty state below two reps", async () => {
    api.board = manager; const first = mount(<MatchupCard dealershipId="store-1" who="boss" scope="d" />);
    const card = await screen.findByRole("link", { name: /View all matchups/ });
    expect(card).toHaveTextContent("2 games this week · 1 bye");
    first.unmount();
    api.board = { ...base, status: "none", eligible: 1, matchups: [], scores: [], standings: [], weeks: [] };
    mount(<MatchupCard dealershipId="store-2" who="boss" scope="d" />);
    expect(await screen.findByText("The league starts when two sales reps are on the team.")).toBeInTheDocument();
  });
});

describe("game page", () => {
  const back = { to: "/d/$dealershipId", label: "Back to Sales Tower" } as const;
  it("gives a rep their game, standings and an obvious way back, with no way to change scores", async () => {
    api.board = base; mount(<Ballpark dealershipId="store-1" back={back} />);
    const board = await screen.findByRole("region", { name: "Line score" });
    expect(within(board).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Rep", "AB", "ON", "HR", "TODAY", "F", "OUT", "LOB", "PTS"]);
    expect(within(board).getByRole("row", { name: /Ana Lopez/ })).toHaveTextContent("Ana Lopez21125001" + "38");
    expect(screen.getByRole("link", { name: "Back to Sales Tower" })).toHaveAttribute("href", "/d/store-1");
    expect(within(screen.getByRole("region", { name: "Saturday pipeline" })).getByText(/appointments due Saturday/)).toHaveTextContent("2 appointments due Saturday");
    expect(within(screen.getByRole("region", { name: "Weekend forecast" })).getByText("38 – 59 pts")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Weekend forecast" })).getByText("Estimate")).toBeInTheDocument();
    const table = screen.getByRole("region", { name: "League standings" });
    expect(within(table).getByRole("row", { name: /Ana Lopez/ })).toHaveTextContent("Ana Lopez201.8333");
    expect(within(table).getByRole("row", { name: /Ben Carter/ })).toHaveTextContent("Ben CarterChallenge ×1120.3333");
    expect(screen.queryByRole("region", { name: "Manager's desk" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Finalize|Record|Void/ })).not.toBeInTheDocument();
  });
  it("shows a manager every matchup, the bye and recognition badges, and holds finalizing until Sunday", async () => {
    api.board = manager; mount(<Ballpark dealershipId="store-1" back={back} />);
    const board = await screen.findByRole("region", { name: "Line score" });
    expect(within(board).getAllByRole("row", { name: /^Game \d/ })).toHaveLength(2);
    expect(within(board).getByText("Saturday Challenge · beat 20 (own average) · Challenge badge")).toBeInTheDocument();
    const cy = within(board).getByRole("row", { name: /Cy Young/ });
    expect(cy).toHaveTextContent("Hat Trick"); expect(cy).toHaveTextContent("Grand Slam"); expect(cy).toHaveTextContent("100");
    expect(screen.getByRole("button", { name: "Finalize the week" })).toBeDisabled();
    expect(screen.getByText("The week can be finalized on Sunday or later.")).toBeInTheDocument();
  });
  it("finalizes once after confirmation and reports a week another manager already finalized", async () => {
    api.board = { ...manager, can_finalize: true, today: "2026-12-20" }; api.finalize.mockResolvedValue({ status: "final", already_final: true });
    mount(<Ballpark dealershipId="store-1" back={back} />);
    fireEvent.click(await screen.findByRole("button", { name: "Finalize the week" }));
    expect(api.finalize).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, finalize" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("This week was already final."));
    expect(api.finalize).toHaveBeenCalledExactlyOnceWith("store-1", "2026-12-14");
  });
  it("records manager activity only with a source reference and surfaces a duplicate refusal", async () => {
    api.board = manager; api.record.mockRejectedValue({ message: "That source or reference is already recorded for this rep" });
    mount(<Ballpark dealershipId="store-1" back={back} />);
    const desk = await screen.findByRole("region", { name: "Manager's desk" });
    expect(within(desk).getByLabelText("Source / reference")).toBeRequired();
    fireEvent.change(within(desk).getByLabelText("Rep"), { target: { value: "ben" } });
    fireEvent.change(within(desk).getByLabelText("How many"), { target: { value: "6" } });
    fireEvent.change(within(desk).getByLabelText("Source / reference"), { target: { value: "Phone report 12/16" } });
    fireEvent.click(within(desk).getByRole("button", { name: "Record" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That source or reference is already recorded for this rep"));
    expect(api.record).toHaveBeenCalledExactlyOnceWith({ dealershipId: "store-1", userId: "ben", kind: "call", day: "2026-12-16", quantity: 6, sourceRef: "Phone report 12/16", note: "" });
  });
  it("locks a final week: no entry form, no void, scores marked final", async () => {
    api.board = { ...manager, status: "final", matchups: manager.matchups.map((m) => (m.id === "g1" ? { ...m, home_points: 38, away_points: 3 } : m)),
      entries: [{ id: "e1", user_id: "ben", kind: "csi", local_day: "2026-12-15", quantity: 1, source_ref: "Survey 88", note: null, created_at: "2026-12-15T18:00:00Z", voided_at: null, void_reason: null }] };
    mount(<Ballpark dealershipId="store-1" back={back} />);
    expect(await screen.findByText("This week is final.")).toBeInTheDocument();
    expect(screen.getByText(/Ref: Survey 88/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Record|Void|Finalize/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Weekend forecast" })).not.toBeInTheDocument();
  });
  it.each([[0, "No lineup yet"], [1, "One rep can't play alone"]])("explains an empty league with %i eligible reps", async (eligible, heading) => {
    api.board = { ...base, status: "none", eligible, matchups: [], scores: [], standings: [], weeks: [] };
    mount(<Ballpark dealershipId="store-1" back={back} />);
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Line score" })).not.toBeInTheDocument();
  });
});

describe("league addresses follow the chosen viewpoint", () => {
  it("maps the game page between the management and salesperson workspaces", () => {
    expect(salespersonPath("/d/store-1/league", "store-1")).toBe("/c/store-1/league");
    expect(managementPath("/c/store-1/league", "store-1")).toBe("/d/store-1/league");
  });
});
