import { Link } from "@tanstack/react-router";
import type { LeagueBoard, LeagueMatchup, LeagueScore } from "@/lib/league/queries";
import { COMPARE_ORDER, LOOKS, POINTS, STAT_NAMES, badges, byeOutcome, closestFirst, firstName, forecast, gameStanding, standingText, weekLabel, type HelmetPicks, type LeagueSearch, type Sport } from "@/lib/league/rules";
import { BattingDuel, FootballField, ProfileHelmet } from "./Football";

export const ZERO: Omit<LeagueScore, "user_id"> = { ab: 0, onb: 0, hr: 0, fouls: 0, outs: 0, lob: 0, calls: 0, csi: 0, dave: 0, scans: 0, today_pts: 0, pts: 0, max_day_hr: 0, sat_appts: 0, weekend_appts: 0 };
export type LeagueTo = "/d/$dealershipId/league" | "/c/$dealershipId/league";
type Ctx = { b: LeagueBoard; sport: Sport; dealershipId: string; to: LeagueTo; search: LeagueSearch; picks?: HelmetPicks };

const nameOf = (b: LeagueBoard, id: string) => b.names[id] ?? "Team member";
const scoreOf = (b: LeagueBoard, id: string): LeagueScore => b.scores.find((s) => s.user_id === id) ?? { user_id: id, ...ZERO };
/** A finalized game shows the points frozen on the game itself; a game in play shows the live verified score. */
const points = (b: LeagueBoard, m: LeagueMatchup) => ({
  home: b.status === "final" && m.home_points !== null ? m.home_points : scoreOf(b, m.home_user).pts,
  away: !m.away_user ? null : b.status === "final" && m.away_points !== null ? m.away_points : scoreOf(b, m.away_user).pts,
});
const byeLine = (pts: number, target: number | null, final: boolean, beaten: boolean | null) => {
  const out = final && beaten !== null ? (beaten ? "beaten" : "short") : byeOutcome(pts, target);
  return out === "baseline" ? "First week, setting a baseline" : out === "beaten" ? `Target ${target} beaten · Challenge badge` : final ? `Target ${target} not beaten` : `Needs more than ${target}`;
};
/** Keeps the week and list order in the address, dropping whatever is not set. */
const withGame = (search: LeagueSearch, game?: string): LeagueSearch => ({ ...(search.week ? { week: search.week } : {}), ...(search.sort ? { sort: search.sort } : {}), ...(game ? { game } : {}) });

/** Manager's list: every game of the week as a real link, with its margin and status, optionally closest first. */
export function GameList({ b, sport, dealershipId, to, search, onSearch, picks }: Ctx & { onSearch: (next: LeagueSearch) => void }) {
  const final = b.status === "final";
  const rows = b.matchups.map((m, i) => { const p = points(b, m); return { m, n: i + 1, p, margin: p.away === null ? null : Math.abs(p.home - p.away) }; });
  const shown = search.sort === "close" ? closestFirst(rows) : rows;
  return (
    <section className="league-games" aria-label="This week's games">
      <div className="league-games-head">
        <h2>{final ? "Final scores" : "This week's games"}</h2>
        {rows.filter((r) => r.margin !== null).length > 1 && <div role="group" aria-label="Order games" className="league-sort">
          <button type="button" aria-pressed={!search.sort} onClick={() => onSearch({ ...(search.week ? { week: search.week } : {}) })}>Schedule order</button>
          <button type="button" aria-pressed={search.sort === "close"} onClick={() => onSearch({ ...(search.week ? { week: search.week } : {}), sort: "close" })}>Closest first</button>
        </div>}
      </div>
      <ul className="league-gamecards">
        {shown.map(({ m, n, p, margin }) => {
          const home = nameOf(b, m.home_user), away = m.away_user ? nameOf(b, m.away_user) : null;
          const title = away ? `Game ${n}` : "Saturday Challenge";
          const status = away && p.away !== null ? standingText(gameStanding(p.home, p.away, final), home, away, p.home) : byeLine(p.home, m.bye_target, final, m.bye_beaten);
          return (
            <li key={m.id}>
              <Link to={to} params={{ dealershipId }} search={withGame(search, m.id)} className="league-gamecard" aria-label={`${title}: ${home} ${p.home}${away ? `, ${away} ${p.away}` : ""}. ${status}. Open this game`}>
                <span className="league-gamecard-top"><b>{title}</b><span className={`league-chip${final ? " final" : ""}`}>{final ? "Final" : "In play"}</span></span>
                {sport === "football"
                  ? <FootballField {...(picks ? { picks } : {})} home={{ id: m.home_user, name: home, pts: p.home }} away={m.away_user && away && p.away !== null ? { id: m.away_user, name: away, pts: p.away } : null} byeNote={m.bye_target === null ? "First week baseline" : `Beat ${m.bye_target}`} />
                  : <BattingDuel {...(picks ? { picks } : {})} home={{ id: m.home_user, name: home, pts: p.home }} away={m.away_user && away && p.away !== null ? { id: m.away_user, name: away, pts: p.away } : null} byeNote={m.bye_target === null ? "First week baseline" : `Beat ${m.bye_target}`} />}
                <span className="league-gamecard-foot"><span>{status}</span>{margin !== null && <span className="league-margin">Margin {margin}</span>}<span className="league-open">Open game →</span></span>
              </Link>
            </li>);
        })}
      </ul>
    </section>
  );
}

/** One game only. `m` always comes from the board the database returned for this person, dealership and week. */
export function GameDetail({ b, sport, dealershipId, m, n, picks }: Ctx & { m: LeagueMatchup; n: number }) {
  const look = LOOKS[sport];
  const final = b.status === "final";
  const p = points(b, m);
  const home = nameOf(b, m.home_user), away = m.away_user ? nameOf(b, m.away_user) : null;
  const hs = scoreOf(b, m.home_user), as = m.away_user ? scoreOf(b, m.away_user) : null;
  const title = away ? `Game ${n}` : "Saturday Challenge";
  const status = away && p.away !== null ? standingText(gameStanding(p.home, p.away, final), home, away, p.home) : byeLine(p.home, m.bye_target, final, m.bye_beaten);
  const abbr = (k: string) => look.columns.find((c) => c.key === k)?.label;
  const sides = as ? [hs, as] : [hs];
  return (
    <>
      <section className="league-detail-head" aria-label="Game summary">
        <p className="league-detail-kicker">{weekLabel(b.week_start)} · <span className={`league-chip${final ? " final" : ""}`}>{final ? "Final" : "In play"}</span></p>
        <h2>{title}: {away ? `${home} vs ${away}` : home}</h2>
        <p className="league-detail-status" role="status">{status}</p>
        {sport === "football"
          ? <div className="league-fields solo"><FootballField {...(picks ? { picks } : {})} label={title} home={{ id: m.home_user, name: home, pts: p.home }} away={m.away_user && away && p.away !== null ? { id: m.away_user, name: away, pts: p.away } : null} byeNote={m.bye_target === null ? "First week baseline" : `Beat ${m.bye_target}`} /></div>
          : <div className="league-fields solo"><BattingDuel {...(picks ? { picks } : {})} label={title} home={{ id: m.home_user, name: home, pts: p.home }} away={m.away_user && away && p.away !== null ? { id: m.away_user, name: away, pts: p.away } : null} byeNote={m.bye_target === null ? "First week baseline" : `Beat own average ${m.bye_target}`} /></div>}
      </section>

      {!away && <section className="league-challenge" aria-label="Saturday Challenge">
        <h2>Saturday Challenge</h2>
        <p>{firstName(home)} has no opponent this week and plays their own average from earlier finalized weeks.</p>
        <dl>
          <div><dt>Points this week</dt><dd>{p.home}</dd></div>
          <div><dt>Personal target</dt><dd>{m.bye_target === null ? "None yet" : `More than ${m.bye_target}`}</dd></div>
          <div><dt>{final ? "Result" : "Status"}</dt><dd>{byeLine(p.home, m.bye_target, final, m.bye_beaten)}</dd></div>
        </dl>
        <p>{m.bye_target === null ? "There is no finalized week to average yet, so this week sets the baseline." : "Matching the average is not enough; only more points earns the Challenge badge."} A bye week is never a win, loss or tie, and every point still counts.</p>
      </section>}

      <section className="league-board" aria-label="Line score">
        <div className="league-board-cap"><span>{final ? "Final" : "Line score"}</span><span>{title}</span></div>
        <div className="league-board-scroll">
          <table>
            <thead><tr><th scope="col" className="league-rep">Rep</th>{look.columns.map((c) => <th key={c.label} scope="col">{c.label}</th>)}</tr></thead>
            <MatchupRows m={m} n={n} name={(id) => nameOf(b, id)} score={(id) => scoreOf(b, id)} final={final} sport={sport} {...(picks ? { picks } : {})} />
          </table>
        </div>
        <p className="league-board-note">{look.note}</p>
      </section>

      <section className="league-compare" aria-label={as ? "Side by side" : "Activity breakdown"}>
        <h2>{as ? "Side by side" : "Activity breakdown"}</h2>
        <table>
          <thead><tr><th scope="col">Stat</th><th scope="col">{firstName(home)}</th>{away && <th scope="col">{firstName(away)}</th>}</tr></thead>
          <tbody>{COMPARE_ORDER.filter((k) => !(final && k === "today_pts")).map((k) => { const top = as ? Math.max(hs[k], as[k]) : null; return (
            <tr key={k}><th scope="row">{STAT_NAMES[k]}{abbr(k) && <small>{abbr(k)}</small>}</th>
              {sides.map((s) => <td key={s.user_id} className={top !== null && as && hs[k] !== as[k] && s[k] === top ? "ahead" : undefined}>{s[k]}</td>)}</tr>); })}</tbody>
        </table>
        <p>Counts come from verified dealership records and manager entries. A higher count of missed appointments or closed lost is not a lead.</p>
      </section>

      {!final && <div className="league-clips">
        <section className="league-clip" aria-label="Saturday pipeline">
          <h2>Saturday Pipeline</h2>
          <ul>{sides.map((s) => <li key={s.user_id}><span>{firstName(nameOf(b, s.user_id))}</span><span>{s.sat_appts} Saturday · {s.lob} still open</span></li>)}</ul>
          <p>Appointments due Saturday, and shoppers who checked in this week and are still open.</p>
        </section>
        <section className="league-clip" aria-label="Weekend forecast">
          <h2>Weekend Forecast <span className="league-est">Estimate</span></h2>
          <ul>{sides.map((s) => { const f = forecast(s.pts, s.weekend_appts); return <li key={s.user_id}><span>{firstName(nameOf(b, s.user_id))}</span><span>{f.low === f.high ? `${f.low}` : `${f.low} – ${f.high}`} pts</span></li>; })}</ul>
          <p>Not a score. Low end is today's points; high end adds +{POINTS.on} for every weekend appointment still on the book, as if each one arrives. Deliveries, calls and other plays are not predicted.</p>
        </section>
      </div>}
      <p className="league-foot">{final ? "This game is final. Its scores are locked." : "Scores come from verified dealership records and update as the week is played."}</p>
    </>
  );
}

export function MatchupRows({ m, n, name, score, final, sport, picks }: { m: LeagueMatchup; n: number; name: (id: string) => string; score: (id: string) => LeagueScore; final: boolean; sport: Sport; picks?: HelmetPicks }) {
  const cols = LOOKS[sport].columns;
  const ids = m.away_user ? [m.home_user, m.away_user] : [m.home_user];
  const top = m.away_user ? Math.max(...ids.map((id) => score(id).pts)) : null;
  const tie = m.away_user ? score(m.home_user).pts === score(m.away_user).pts : false;
  const bye = !m.away_user ? byeOutcome(score(m.home_user).pts, m.bye_target) : null;
  return (
    <tbody>
      <tr className="league-game"><th colSpan={cols.length + 1} scope="rowgroup">{m.away_user ? `Game ${n}${final ? (tie ? " · Tie" : "") : ""}`
        : `Saturday Challenge · ${bye === "baseline" ? "first week, setting a baseline" : `beat ${m.bye_target} (own average)`}${bye === "beaten" ? " · Challenge badge" : ""}`}</th></tr>
      {ids.map((id) => { const s = score(id); const bd = badges(s); return (
        <tr key={id} className={final && top !== null && !tie && s.pts === top ? "league-win" : undefined}>
          <th scope="row" className="league-rep"><ProfileHelmet id={id} sport={sport} {...(picks ? { picks } : {})} />{name(id)}{bd.hatTrick && <em>Hat Trick</em>}{bd.grandSlam && <em>Grand Slam</em>}{final && top !== null && !tie && s.pts === top && <em>W</em>}</th>
          {cols.map((c) => <td key={c.label} className={c.key === "pts" ? "league-pts" : c.key === "hr" && s.hr ? "league-hr" : undefined}>{c.key === "today_pts" && final ? "—" : s[c.key]}</td>)}
        </tr>); })}
    </tbody>
  );
}
