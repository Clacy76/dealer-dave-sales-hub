import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import park from "@/assets/league/ballpark.jpg.asset.json";
import { confirmLeaguePlay, finalizeLeagueWeek, leagueBoardQuery, leaguePendingQuery, recordLeagueEntry, voidLeagueEntry, type LeagueBoard, type LeagueScore } from "@/lib/league/queries";
import { LOOKS, POINTS, addDays, firstName, fmtPct, forecast, previewPicks, sortStandings, weekLabel, winPct, type HelmetPicks, type LeagueSearch, type Sport } from "@/lib/league/rules";
import { useLeagueSport } from "@/lib/league/sport";
import { leagueScheduleQuery, useHelmetPicks } from "@/lib/league/locker";
import { HelmetPicker } from "./HelmetPicker";
import { BattingDuel, FootballField, ProfileHelmet, SportSwitch } from "./Football";
import { GameDetail, GameList, MatchupRows, ZERO, type LeagueTo } from "./Games";
import { CollapsibleSection } from "./CollapsibleSection";

const PENNANTS = ["#c8102e", "#f2a900", "#1f6feb", "#1a936f", "#7b2cbf", "#e36414", "#0aa1a1"];
const message = (e: unknown) => (e && typeof e === "object" && "message" in e && typeof e.message === "string" ? e.message : "Something went wrong. Nothing was changed.");

/** The game page. Everything shown comes from `league_board`, which already limits a rep to their own game. */
/** What one rep is sent: their own game and scores, nothing to manage. Used when a manager looks at the salesperson's page. */
function repBoard(b: LeagueBoard, who: string): LeagueBoard {
  const matchups = b.matchups.filter((m) => m.home_user === who || m.away_user === who);
  const ids = new Set(matchups.flatMap((m) => [m.home_user, m.away_user]));
  return { ...b, is_manager: false, me: who, can_finalize: false, matchups, scores: b.scores.filter((s) => ids.has(s.user_id)), entries: [] };
}

export function Ballpark({ dealershipId, back, scope = "d", search: fromAddress, onSearch, repView = false }: {
  /** The salesperson's page: own game, standings, legend and forecast only, even for a manager looking at it. */
  repView?: boolean;
  dealershipId: string; back: { to: "/d/$dealershipId" | "/c/$dealershipId/leads"; label: string }; scope?: "d" | "c";
  /** Week, game and list order from the page address; without them the page keeps the week itself. */
  search?: LeagueSearch; onSearch?: (next: LeagueSearch) => void;
}) {
  const [local, setLocal] = useState<LeagueSearch>({});
  const search = fromAddress ?? local, go = onSearch ?? setLocal;
  const week = search.week ?? null;
  const to: LeagueTo = scope === "d" ? "/d/$dealershipId/league" : "/c/$dealershipId/league";
  const { sport, setSport, saving: sportSaving, loading: sportLoading, readError: sportReadError, error: sportError } = useLeagueSport(dealershipId, week);
  const q = useQuery(leagueBoardQuery(dealershipId, week));
  const qc = useQueryClient();
  const all = q.data;
  const savedPicks = useHelmetPicks(dealershipId);
  // A manager on the salesperson's page sees exactly what one rep sees; they may choose which rep to look at.
  const [asRep, setAsRep] = useState<string | null>(null);
  const lineup = all ? [...new Set(all.matchups.flatMap((m) => (m.away_user ? [m.home_user, m.away_user] : [m.home_user])))] : [];
  const preview = Boolean(repView && all?.is_manager);
  const focus = all && preview ? (asRep && lineup.includes(asRep) ? asRep : lineup.includes(all.me) ? all.me : lineup[0] ?? all.me) : null;
  const b = all && focus ? repBoard(all, focus) : all;
  const picks = all && preview ? previewPicks(savedPicks, all.me, focus, lineup) : savedPicks;
  const borrowed = picks !== savedPicks;
  const refresh = () => qc.invalidateQueries({ queryKey: ["league-board", dealershipId] });

  // Celebrate a new delivery when a refreshed score shows more home runs than the last one for the same week.
  const seen = useRef<{ week: string; hr: Map<string, number> } | null>(null);
  const [homer, setHomer] = useState<string | null>(null);
  useEffect(() => {
    if (!b || b.status !== "open") return;
    const now = new Map(b.scores.map((s) => [s.user_id, s.hr]));
    const prev = seen.current;
    if (prev && prev.week === b.week_start) for (const [id, hr] of now) if (hr > (prev.hr.get(id) ?? hr)) setHomer(b.names[id] ?? "A rep");
    seen.current = { week: b.week_start, hr: now };
  }, [b]);
  useEffect(() => { if (!homer) return; const t = setTimeout(() => setHomer(null), 6000); return () => clearTimeout(t); }, [homer]);

  if (sportLoading) return <div className="league-park"><p role="status" className="league-empty">Loading the lineup…</p></div>;
  const gameError = q.error || sportReadError;
  return (
    <div className={`league-park sport-${sport}`}>
      <div className="league-sky" style={sport === "baseball" ? { backgroundImage: `linear-gradient(oklch(0.1 0.04 255 / 0.45), oklch(0.1 0.04 255 / 0.1) 45%, oklch(0.14 0.04 255 / 0) 78%, oklch(0.14 0.04 255) 100%), url(${park.url})` } : undefined}>
      <div className="league-top">
        {search.game
          ? <Link to={to} params={{ dealershipId }} search={{ ...(b && search.week ? { week: search.week } : {}), ...(search.sort ? { sort: search.sort } : {}) }} className="league-back"><ArrowLeft className="size-5" aria-hidden />{!b || b.is_manager ? "Back to All Matchups" : "Back to My Matchup"}</Link>
          : <Link to={back.to} params={{ dealershipId }} className="league-back"><ArrowLeft className="size-5" aria-hidden />{back.label}</Link>}
        {all?.is_manager && !repView && b?.status === "open"
          ? <div className="league-game-lock"><SportSwitch sport={sport} onChange={setSport} disabled={sportSaving} /><small>{sportSaving ? "Locking the game…" : "Locked for everyone · future weeks"}</small>{sportError && <span role="alert">{sportError}</span>}</div>
          : <span className="league-sport-lock"><LockKeyhole className="size-4" aria-hidden />{LOOKS[sport].name} · Manager locked</span>}
        {b && b.weeks.length > 0 && !search.game && <label className="league-week">Week
          <select value={b.week_start} onChange={(e) => go({ ...(e.target.value === b.current_week ? {} : { week: e.target.value }), ...(search.sort ? { sort: search.sort } : {}) })}>
            {!b.weeks.some((w) => w.week_start === b.week_start) && <option value={b.week_start}>{weekLabel(b.week_start)}</option>}
            {b.weeks.map((w) => <option key={w.week_start} value={w.week_start}>{weekLabel(w.week_start)}{w.status === "final" ? " · Final" : ""}</option>)}
          </select></label>}
      </div>
      <header className="league-title">
        <p>Dealer IQ</p>
        <h1>{LOOKS[sport].name} Sales League</h1>
        {b && <p className="league-sub">{weekLabel(b.week_start)} · {b.status === "final" ? "Final" : b.status === "open" ? "In play" : "No games"}</p>}
      </header>
      </div>
      {all && preview && lineup.length > 0 && <div className="league-preview">
        <label>Salesperson view · showing<select value={focus ?? ""} onChange={(e) => setAsRep(e.target.value)}>{lineup.map((id) => <option key={id} value={id}>{all.names[id] ?? "Team member"}</option>)}</select></label>
        <small>Only managers get this picker. A salesperson sees only their own game. Scores are managed from the Manager view.</small>
        {borrowed && focus && <small role="note">You have no game this week, so your saved helmet is shown on {all.names[focus] ?? "this rep"}'s side as a preview. Their own helmet is not changed.</small>}
      </div>}
      {homer && <div className="league-homer" role="status"><span aria-hidden className="league-burst" /><strong>{LOOKS[sport].delivery}</strong> {homer} delivered one.</div>}
      {gameError && (search.game || search.week) ? <Unavailable dealershipId={dealershipId} to={to} what={search.game ? "game" : "week"} />
        : gameError ? <p role="alert" className="league-empty">Couldn't load the league. <button type="button" onClick={() => void Promise.all([q.refetch(), qc.invalidateQueries({ queryKey: ["league-sport", dealershipId, week] })])}>Try again</button></p>
        : !b ? <p role="status" className="league-empty">Loading the lineup…</p>
        : search.game ? (() => { const n = b.matchups.findIndex((m) => m.id === search.game); const m = b.matchups[n];
            return m ? <GameDetail b={b} sport={sport} dealershipId={dealershipId} to={to} search={search} m={m} n={n + 1} picks={picks} /> : <Unavailable dealershipId={dealershipId} to={to} what="game" />; })()
        : <Game b={b} sport={sport} dealershipId={dealershipId} onChanged={refresh} to={to} search={search} onSearch={go} picks={picks} ownPicks={savedPicks} self={repView && all ? all.me : null} />}
    </div>
  );
}

/** One safe answer for a game or week that is wrong, from another store, not this person's, or no longer scheduled. */
function Unavailable({ dealershipId, to, what }: { dealershipId: string; to: LeagueTo; what: "game" | "week" }) {
  return (
    <div className="league-empty" role="alert">
      <h2>That {what} isn't available</h2>
      <p>It may belong to another week or dealership, no longer be on the schedule, or not be yours to open. Nothing was changed.</p>
      <Link to={to} params={{ dealershipId }} className="league-back"><ArrowLeft className="size-5" aria-hidden />Back to this week's matchups</Link>
    </div>
  );
}

function Game({ b, sport, dealershipId, onChanged, to, search, onSearch, picks, ownPicks, self }: { picks: HelmetPicks; /** Helmets exactly as saved, for the person's own picker. */ ownPicks: HelmetPicks; /** Set on the salesperson's page: the signed-in person, who may pick their own helmet. */ self: string | null; b: LeagueBoard; sport: Sport; dealershipId: string; onChanged: () => Promise<void>; to: LeagueTo; search: LeagueSearch; onSearch: (next: LeagueSearch) => void }) {
  const look = LOOKS[sport];
  const Field = sport === "football" ? FootballField : BattingDuel;
  const name = (id: string) => b.names[id] ?? "Team member";
  const score = (id: string): LeagueScore => b.scores.find((s) => s.user_id === id) ?? { user_id: id, ...ZERO };
  const final = b.status === "final";
  const mine = b.matchups.find((m) => m.home_user === b.me || m.away_user === b.me);
  const roster = [...new Set(b.matchups.flatMap((m) => (m.away_user ? [m.home_user, m.away_user] : [m.home_user])))];
  const shown = b.scores.length ? b.scores : [];
  const sum = (k: keyof Omit<LeagueScore, "user_id">) => (b.is_manager ? shown : shown.filter((s) => s.user_id === b.me)).reduce((n, s) => n + s[k], 0);
  const standings = sortStandings(b.standings, name);

  if (b.status === "none") return (
    <>
      <div className="league-empty" role="status">
        {b.week_start !== b.current_week ? <><h2>No games that week</h2><p>Nothing was scheduled for {weekLabel(b.week_start)}.</p></>
          : b.eligible === 0 ? <><h2>No lineup yet</h2><p>The league uses your active sales reps. Add salespeople in Sales Team and the first week is scheduled automatically.</p></>
          : b.eligible === 1 ? <><h2>One rep can't play alone</h2><p>There is one active sales rep on the team. Matchups start as soon as a second rep joins.</p></>
          : <><h2>No games this week</h2><p>This week's schedule has not been created yet. Refresh to try again.</p></>}
      </div>
      {standings.length > 0 && <Standings rows={standings} name={name} sport={sport} picks={picks} />}
    </>
  );

  return (
    <>
      {sport === "baseball" && <ul className="league-pennants" aria-label="This week's lineup">
        {roster.map((id, i) => <li key={id} style={{ ["--pennant" as string]: PENNANTS[i % PENNANTS.length] }}><span>{firstName(name(id))}</span></li>)}
      </ul>}
      {!b.is_manager && b.matchups.length > 0 && <div className={`league-fields${b.matchups.length === 1 ? " solo" : ""}`} aria-label="This week's games">
        {b.matchups.map((m, i) => <Field key={m.id} picks={picks} label={m.away_user ? `Game ${i + 1}` : "Saturday Challenge"} home={{ id: m.home_user, name: name(m.home_user), pts: score(m.home_user).pts }}
          away={m.away_user ? { id: m.away_user, name: name(m.away_user), pts: score(m.away_user).pts } : null}
          byeNote={m.bye_target === null ? "First week baseline" : `Beat ${m.bye_target}`} />)}
      </div>}

      {b.is_manager && b.matchups.length > 0 && <GameList b={b} sport={sport} dealershipId={dealershipId} to={to} search={search} onSearch={onSearch} picks={picks} />}

      <section className="league-board" aria-label="Line score">
        <div className="league-board-cap"><span>{final ? "Final" : "Line score"}</span><span>{b.is_manager ? "All matchups" : mine ? "My matchup" : "This week"}</span></div>
        <div className="league-board-scroll">
          <table>
            <thead><tr><th scope="col" className="league-rep">Rep</th>{look.columns.map((c) => <th key={c.label} scope="col">{c.label}</th>)}</tr></thead>
            {b.matchups.map((m, i) => <MatchupRows key={m.id} m={m} n={i + 1} name={name} score={score} final={final} sport={sport} picks={picks} />)}
          </table>
        </div>
        {!b.matchups.length && <p className="league-board-note">You're not in this week's lineup. League standings are below.</p>}
        <p className="league-board-note">{look.note}</p>
      </section>

      {b.matchups.length > 0 && <ul className="league-strip" aria-label={b.is_manager ? "League activity this week" : "My activity this week"}>
        {look.strip.map((x) => <li key={x.label}><strong>{sum(x.key)}</strong><span>{x.label}</span></li>)}
      </ul>}

      <div className="league-clips">
        {b.matchups.length > 0 && <section className="league-clip" aria-label="Saturday pipeline">
          <h2>Saturday Pipeline</h2>
          <p className="league-clip-big"><strong>{sum("sat_appts")}</strong> {sum("sat_appts") === 1 ? "appointment" : "appointments"} due Saturday</p>
          <p className="league-clip-big"><strong>{sum("lob")}</strong> active {look.runners[sum("lob") === 1 ? 0 : 1]}</p>
          <p>These are shoppers who checked in this week and are still open. Bring them home.</p>
          <Link to="/c/$dealershipId/calendar" params={{ dealershipId }} className="league-clip-link">Open appointments →</Link>
        </section>}
        {!final && b.matchups.length > 0 && <section className="league-clip" aria-label="Weekend forecast">
          <h2>Weekend Forecast <span className="league-est">Estimate</span></h2>
          <ul>{(b.is_manager ? b.scores : b.scores.filter((s) => mine && [mine.home_user, mine.away_user].includes(s.user_id))).map((s) => { const f = forecast(s.pts, s.weekend_appts); return (
            <li key={s.user_id}><span>{firstName(name(s.user_id))}</span><span>{f.low === f.high ? `${f.low}` : `${f.low} – ${f.high}`} pts</span></li>); })}</ul>
          <p>Not a score. Low end is today's points; high end adds +{POINTS.on} for every weekend appointment still on the book, as if each one arrives. Deliveries, calls and other plays are not predicted.</p>
        </section>}
        <section className="league-clip" aria-label="Scoring legend">
          <h2>Scoring Legend</h2>
          <ul>{look.legend.map((l) => <li key={l.play}><span>{l.play}<small>{l.means}</small></span><span>{l.pts}</span></li>)}</ul>
          <p>Hat Trick: 3 deliveries in one day. Grand Slam: 4 in the week. Badges only, no bonus points.</p>
        </section>
      </div>

      {self && <HelmetPicker dealershipId={dealershipId} userId={self} picks={ownPicks} sport={sport} />}
      {self && <WeekMatchups dealershipId={dealershipId} week={b.week_start === b.current_week ? null : b.week_start} me={b.me} />}
      <Standings rows={standings} name={name} sport={sport} picks={picks} />
      {b.is_manager && <ManagerDesk b={b} dealershipId={dealershipId} roster={roster} name={name} onChanged={onChanged} />}
      {!b.is_manager && <p className="league-foot">Scores come from verified dealership records. Only a manager can add calls or CSI, correct an entry or finalize the week.</p>}
    </>
  );
}

/** Who plays whom this week, for a salesperson. Names only; other games' points and detail stay with managers. */
function WeekMatchups({ dealershipId, week, me }: { dealershipId: string; week: string | null; me: string }) {
  const games = useQuery(leagueScheduleQuery(dealershipId, week)).data;
  if (!games?.length) return null;
  return (
    <CollapsibleSection id="week-matchups-panel" title="This Week's Matchups" label="This week's matchups" className="league-schedule">
      <ol>{games.map((g, i) => { const mine = g.home === me || g.away === me; return (
        <li key={g.home} className={mine ? "mine" : undefined}><span>{g.away ? `Game ${i + 1}` : "Bye"}</span><b>{g.away_name ? `${g.home_name} vs ${g.away_name}` : `${g.home_name} · Saturday Challenge`}</b>{mine && <em>Your game</em>}</li>); })}</ol>
      <p>Other games' scores stay with your managers. Results show in the standings once the week is final.</p>
    </CollapsibleSection>
  );
}

function Standings({ rows, name, sport, picks }: { rows: LeagueBoard["standings"]; name: (id: string) => string; sport: Sport; picks: HelmetPicks }) {
  return (
    <CollapsibleSection id="league-standings-panel" title="League Standings" label="League standings" className="league-standings">
      <div className="league-board-scroll"><table>
        <thead><tr><th scope="col" className="league-rep">Rep</th><th scope="col">W</th><th scope="col">L</th><th scope="col">T</th><th scope="col">PCT</th><th scope="col">GP</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.user_id}><th scope="row" className="league-rep"><ProfileHelmet id={r.user_id} sport={sport} picks={picks} />{name(r.user_id)}{r.challenges > 0 && <em>Challenge ×{r.challenges}</em>}</th><td>{r.w}</td><td>{r.l}</td><td>{r.t}</td><td>{fmtPct(winPct(r.w, r.l, r.t))}</td><td>{r.w + r.l + r.t}</td></tr>))}</tbody>
      </table></div>
      <p>Standings count finalized weeks only. A tie is half a win. A bye week is never a win, loss or tie.</p>
    </CollapsibleSection>
  );
}

function ManagerDesk({ b, dealershipId, roster, name, onChanged }: { b: LeagueBoard; dealershipId: string; roster: string[]; name: (id: string) => string; onChanged: () => Promise<void> }) {
  const final = b.status === "final";
  const lastDay = addDays(b.week_start, 6) < b.today ? addDays(b.week_start, 6) : b.today;
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [form, setForm] = useState({ userId: "", kind: "call" as "call" | "csi", day: lastDay, quantity: "1", sourceRef: "", note: "" });
  const [voiding, setVoiding] = useState<{ id: string; reason: string } | null>(null);
  const qc = useQueryClient();
  const pendingQuery = useQuery({ ...leaguePendingQuery(dealershipId, b.week_start), enabled: !final });
  const pending = (pendingQuery.data ?? []).filter((p) => roster.includes(p.user_id));
  const run = async (work: () => Promise<string>) => { setBusy(true); try { toast.success(await work()); await onChanged(); } catch (e) { toast.error(message(e)); } finally { setBusy(false); } };
  return (
    <section className="league-desk" aria-label="Manager's desk">
      <h2>Manager's Desk</h2>
      <div className="league-desk-row">
        {final ? <p><strong>This week is final.</strong> Scores are locked and standings include it.</p>
          : confirm ? <><p>Lock every score for {weekLabel(b.week_start)}? This cannot be undone.</p>
              <button type="button" className="league-btn" disabled={busy} onClick={() => { setConfirm(false); void run(async () => ((await finalizeLeagueWeek(dealershipId, b.week_start)).already_final ? "This week was already final." : "Week finalized. Standings are updated.")); }}>Yes, finalize</button>
              <button type="button" className="league-btn ghost" onClick={() => setConfirm(false)}>Cancel</button></>
          : <><p>{b.can_finalize ? "The week is ready to finalize." : "The week can be finalized on Sunday or later."}</p>
              <button type="button" className="league-btn" disabled={!b.can_finalize || busy} onClick={() => setConfirm(true)}>Finalize the week</button></>}
      </div>
      {!final && <>
        <h3>Waiting for your confirmation</h3>
        <p>A delivery or arrival a rep marks for themselves scores only after a manager confirms it. One a manager marks, or a delivery with a manager-approved deal, counts right away.</p>
        {pendingQuery.isError ? <p role="alert">Couldn't load what is waiting. Refresh to try again.</p>
          : !pending.length ? <p>Nothing is waiting.</p>
          : <ul className="league-entries" aria-label="Waiting for confirmation">{pending.map((p) => (
            <li key={`${p.kind}-${p.id}`}>
              <span><strong>{name(p.user_id)}</strong> · {p.kind === "sale" ? `Delivery (+${POINTS.hr})` : `Appointment arrived (+${POINTS.on})`} · {p.who}<small>{new Date(p.when).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}{p.user_id === b.me ? " · Another manager must confirm your own" : ""}</small></span>
              <button type="button" className="league-btn" disabled={busy || p.user_id === b.me} onClick={() => void run(async () => { await confirmLeaguePlay(p.kind, p.id); await qc.invalidateQueries({ queryKey: ["league-pending", dealershipId] }); return "Confirmed and added to the audit log."; })}>Confirm</button>
            </li>))}</ul>}
      </>}
      {!final && <form className="league-form" onSubmit={(e) => { e.preventDefault(); void run(async () => {
        await recordLeagueEntry({ dealershipId, userId: form.userId, kind: form.kind, day: form.day, quantity: form.kind === "csi" ? 1 : Number(form.quantity), sourceRef: form.sourceRef, note: form.note });
        setForm({ ...form, sourceRef: "", note: "" }); return "Recorded and added to the audit log."; }); }}>
        <h3>Record verified activity</h3>
        <p>Connected calls and qualifying CSI have no connected source yet, so a manager records them with the source it came from. Each reference can be used once per rep.</p>
        <label>Rep<select required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}><option value="">Choose a rep</option>{roster.map((id) => <option key={id} value={id}>{name(id)}</option>)}</select></label>
        <label>Play<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value === "csi" ? "csi" : "call" })}><option value="call">Connected calls (+1, max 10 a day)</option><option value="csi">Qualifying CSI (+5)</option></select></label>
        <label>Date<input type="date" required min={b.week_start} max={lastDay} value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} /></label>
        {form.kind === "call" && <label>How many<input type="number" required min={1} max={10} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>}
        <label className="wide">Source / reference<input required minLength={2} maxLength={120} placeholder="Phone report line, survey ID…" value={form.sourceRef} onChange={(e) => setForm({ ...form, sourceRef: e.target.value })} /></label>
        <label className="wide">Note (optional)<input maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        <button type="submit" className="league-btn" disabled={busy}>Record</button>
      </form>}
      <h3>This week's manager entries</h3>
      {!b.entries.length ? <p>None recorded.</p> : <ul className="league-entries">{b.entries.map((e) => (
        <li key={e.id} className={e.voided_at ? "voided" : undefined}>
          <span><strong>{name(e.user_id)}</strong> · {e.kind === "csi" ? "Qualifying CSI" : `${e.quantity} connected ${e.quantity === 1 ? "call" : "calls"}`} · {e.local_day}<small>Ref: {e.source_ref}{e.note ? ` · ${e.note}` : ""}{e.voided_at ? ` · Voided: ${e.void_reason ?? ""}` : ""}</small></span>
          {!e.voided_at && !final && (voiding?.id === e.id
            ? <span className="league-void"><input aria-label="Reason for voiding" placeholder="Reason" maxLength={300} value={voiding.reason} onChange={(ev) => setVoiding({ id: e.id, reason: ev.target.value })} />
                <button type="button" className="league-btn" disabled={busy || voiding.reason.trim().length < 2} onClick={() => void run(async () => { await voidLeagueEntry(e.id, voiding.reason); setVoiding(null); return "Entry voided and logged."; })}>Void</button>
                <button type="button" className="league-btn ghost" onClick={() => setVoiding(null)}>Cancel</button></span>
            : <button type="button" className="league-btn ghost" onClick={() => setVoiding({ id: e.id, reason: "" })}>Void…</button>)}
        </li>))}</ul>}
    </section>
  );
}
