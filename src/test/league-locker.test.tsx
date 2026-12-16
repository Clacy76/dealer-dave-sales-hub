import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { LeagueBoard, LeagueScore } from "@/lib/league/queries";

const api = vi.hoisted(() => ({ board: null as unknown }));
const locker = vi.hoisted(() => ({ picks: {} as Record<string, { shell: string; grill: string }>, save: vi.fn(async (_user: string, _pick: { shell: string; grill: string }) => {}), schedule: [] as unknown[] }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, params, search, children, ...rest }: { to: string; params: Record<string, string>; search?: Record<string, string>; children: ReactNode }) => {
    const query = new URLSearchParams(search ?? {}).toString();
    return <a href={Object.entries(params).reduce((p, [k, v]) => p.replace(`$${k}`, v), to) + (query ? `?${query}` : "")} {...rest}>{children}</a>;
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/league/queries", () => ({
  leagueBoardQuery: (d: string, w: string | null = null) => ({ queryKey: ["league-board", d, w], queryFn: async () => api.board }),
  finalizeLeagueWeek: vi.fn(), recordLeagueEntry: vi.fn(), voidLeagueEntry: vi.fn(),
}));
vi.mock("@/lib/league/locker", () => ({
  useHelmetPicks: () => locker.picks, useSaveHelmet: () => locker.save,
  leagueScheduleQuery: (d: string, w: string | null) => ({ queryKey: ["league-schedule", d, w], queryFn: async () => locker.schedule }),
}));
import { Ballpark } from "@/components/league/Ballpark";
import { HelmetPicker } from "@/components/league/HelmetPicker";
import { FootballField } from "@/components/league/Football";
import { GRILLS, SHELLS, jerseys } from "@/lib/league/rules";

const s = (user_id: string, over: Partial<LeagueScore> = {}): LeagueScore => ({ user_id, ab: 0, onb: 0, hr: 0, fouls: 0, outs: 0, lob: 0, calls: 0, csi: 0, dave: 0, scans: 0, today_pts: 0, pts: 0, max_day_hr: 0, sat_appts: 0, weekend_appts: 0, ...over });
const g = (id: string, home_user: string, away_user: string | null) => ({ id, home_user, away_user, home_points: null, away_points: null, bye_target: null, bye_beaten: null });
const manager: LeagueBoard = {
  week_start: "2026-12-14", current_week: "2026-12-14", today: "2026-12-16", status: "open", is_manager: true, me: "boss", eligible: 4, can_finalize: false,
  matchups: [g("g1", "ana", "ben"), g("g2", "cy", "di")], scores: [s("ana", { pts: 38 }), s("ben", { pts: 3 }), s("cy", { pts: 11 }), s("di", { pts: 10 })],
  entries: [{ id: "e1", user_id: "cy", kind: "csi", local_day: "2026-12-15", quantity: 1, source_ref: "Survey 88", note: null, created_at: "2026-12-15T18:00:00Z", voided_at: null, void_reason: null }],
  standings: [{ user_id: "ana", w: 1, l: 0, t: 0, challenges: 0 }], names: { ana: "Ana Lopez", ben: "Ben Carter", cy: "Cy Young", di: "Di Marsh" }, weeks: [{ week_start: "2026-12-14", status: "open" }],
};
const rep: LeagueBoard = { ...manager, is_manager: false, me: "ana", matchups: [manager.matchups[0]!], scores: manager.scores.slice(0, 2), entries: [] };
const schedule = [{ home: "ana", away: "ben", home_name: "Ana Lopez", away_name: "Ben Carter" }, { home: "cy", away: "di", home_name: "Cy Young", away_name: "Di Marsh" }];
const back = { to: "/c/$dealershipId/leads", label: "Back to Leads" } as const;
const open = (props: { repView?: boolean; game?: string }) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <Ballpark dealershipId="store-1" back={back} scope="c" {...(props.repView ? { repView: true } : {})} search={props.game ? { game: props.game } : {}} onSearch={() => {}} /></QueryClientProvider>);
afterEach(() => { cleanup(); vi.clearAllMocks(); locker.picks = {}; locker.schedule = []; });

describe("helmet and grill choice", () => {
  it("uses a rep's own helmet and grill, and keeps an automatic opponent off the same color", () => {
    const [auto] = jerseys("ana", null);
    const [home, away] = jerseys("ben", "ana", { ben: { shell: auto.shell.key, grill: "gold" } });
    expect(home).toMatchObject({ picked: true, shell: { key: auto.shell.key }, grill: { key: "gold" } });
    expect(away.picked).toBe(false); expect(away.shell.key).not.toBe(home.shell.key); expect(away.grill.key).toBe("steel");
    expect(jerseys("ana", "ben")).toEqual(jerseys("ana", "ben"));
  });
  it("lets two reps wear the same color when both chose it, and ignores a saved color that no longer exists", () => {
    const [a, b] = jerseys("ana", "ben", { ana: { shell: "purple", grill: "black" }, ben: { shell: "purple", grill: "white" } });
    expect([a.shell.key, a.grill.key, b.shell.key, b.grill.key]).toEqual(["purple", "black", "purple", "white"]);
    expect(jerseys("ana", null, { ana: { shell: "plaid", grill: "red" } })[0]).toEqual(jerseys("ana", null)[0]);
    expect(jerseys("ana", null, { ana: { shell: "teal", grill: "neon" } })[0]).toMatchObject({ shell: { key: "teal" }, grill: { key: "steel" } });
  });
  it("draws the chosen helmet and grill on the field, mirroring only the right-hand helmet", () => {
    locker.picks = { ana: { shell: "black", grill: "red" } };
    const { container } = render(<FootballField picks={locker.picks} home={{ id: "ana", name: "Ana Lopez", pts: 1 }} away={{ id: "ben", name: "Ben Carter", pts: 2 }} />);
    const [left, right] = [...container.querySelectorAll<HTMLElement>(".fb-helmet")];
    expect(left).toHaveAttribute("data-shell", "black"); expect(left).toHaveAttribute("data-grill", "red");
    expect(left!.style.transform).toBe(""); expect(right!.style.transform).toBe("scaleX(-1)");
  });
  it("saves only the signed-in person's own choice, changing helmet and grill independently", () => {
    locker.picks = { ana: { shell: "blue", grill: "steel" } };
    render(<HelmetPicker dealershipId="store-1" userId="ana" picks={locker.picks} />);
    expect(screen.getAllByRole("radio")).toHaveLength(SHELLS.length + GRILLS.length);
    expect(within(screen.getByRole("group", { name: "Helmet color" })).getByRole("radio", { name: "Blue" })).toBeChecked();
    fireEvent.click(within(screen.getByRole("group", { name: "Helmet color" })).getByRole("radio", { name: "Orange" }));
    expect(locker.save).toHaveBeenLastCalledWith("ana", { shell: "orange", grill: "steel" });
    fireEvent.click(within(screen.getByRole("group", { name: "Grill color" })).getByRole("radio", { name: "Gold" }));
    expect(locker.save).toHaveBeenLastCalledWith("ana", { shell: "blue", grill: "gold" });
  });
});

describe("salesperson's game page", () => {
  it("gives a rep their game, standings, legend, forecast, their helmet picker and a names-only matchup list", async () => {
    api.board = rep; locker.schedule = schedule; open({ repView: true });
    await screen.findByRole("region", { name: "Line score" });
    for (const name of ["League standings", "Scoring legend", "Weekend forecast", "My helmet"]) expect(screen.getByRole("region", { name })).toBeInTheDocument();
    const list = await screen.findByRole("region", { name: "This week's matchups" });
    expect(within(list).getByText("Cy Young vs Di Marsh")).toBeInTheDocument();
    expect(within(list).getByText("Your game")).toBeInTheDocument();
    expect(within(list).queryByRole("link")).not.toBeInTheDocument();
    expect(list).not.toHaveTextContent(/11|10|38/);
    expect(screen.queryByRole("region", { name: "Manager's desk" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Salesperson view · showing/)).not.toBeInTheDocument();
  });
  it("shows a manager exactly one rep's page: no Manager's Desk, no entries, no other game's scores or links", async () => {
    api.board = manager; locker.schedule = schedule; open({ repView: true });
    const board = await screen.findByRole("region", { name: "Line score" });
    expect(within(board).getByRole("row", { name: /Ana Lopez/ })).toBeInTheDocument();
    expect(within(board).queryByRole("row", { name: /Cy Young|Di Marsh/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Manager's desk" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "This week's games" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open this game/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Survey 88/)).not.toBeInTheDocument();
    expect(screen.getByText(/Only a manager can add calls or CSI/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Salesperson view · showing/), { target: { value: "di" } });
    expect(within(screen.getByRole("region", { name: "Line score" })).getByRole("row", { name: /Di Marsh/ })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Line score" })).queryByRole("row", { name: /Ana Lopez/ })).not.toBeInTheDocument();
  });
  it("does not open another pair's game from the salesperson's page, even for a manager", async () => {
    api.board = manager; open({ repView: true, game: "g2" });
    expect(await screen.findByRole("heading", { name: "That game isn't available" })).toBeInTheDocument();
    expect(screen.queryByText(/Cy Young|Di Marsh/, { selector: "h2, th, b" })).not.toBeInTheDocument();
  });
  it("keeps the manager's page as it was: every game, the desk, and no helmet picker", async () => {
    api.board = manager; open({});
    expect(await screen.findByRole("region", { name: "Manager's desk" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Open this game/ })).toHaveLength(2);
    expect(screen.queryByRole("region", { name: "My helmet" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "This week's matchups" })).not.toBeInTheDocument();
  });
});
