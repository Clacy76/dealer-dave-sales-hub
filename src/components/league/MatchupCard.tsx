import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { leagueBoardQuery } from "@/lib/league/queries";
import { byeOutcome, firstName, weekLabel } from "@/lib/league/rules";
import { useLeagueSport } from "@/lib/league/sport";
import { useHelmetPicks } from "@/lib/league/locker";
import { FootballField } from "./Football";

/**
 * Sales Tower "My Matchup" card. The whole card opens the dealership's game page. It shows the rep in view
 * (`who`); a manager who is not in the lineup gets the week's games instead. Read-only.
 */
export function MatchupCard({ dealershipId, who, scope }: { dealershipId: string; who: string; scope: "c" | "d" }) {
  const q = useQuery(leagueBoardQuery(dealershipId));
  const { sport } = useLeagueSport(dealershipId);
  const picks = useHelmetPicks(dealershipId);
  const b = q.data;
  const name = (id: string) => firstName(b?.names[id] ?? "Rep");
  const pts = (id: string) => b?.scores.find((s) => s.user_id === id)?.pts ?? 0;
  const game = b?.matchups.find((m) => m.home_user === who || m.away_user === who);
  const opponent = game ? (game.home_user === who ? game.away_user : game.home_user) : null;
  const games = b?.matchups.filter((m) => m.away_user) ?? [];
  const cta = game ? "View My Matchup" : b?.is_manager && b.status !== "none" ? "View all matchups" : "Open the ballpark";
  return (
    <Link to={scope === "d" ? "/d/$dealershipId/league" : "/c/$dealershipId/league"} params={{ dealershipId }} className={`tower-matchup sport-${sport}`} aria-label={`My Matchup. ${cta}`}>
      <span className="tower-matchup-head"><span>My Matchup</span><span>{b ? weekLabel(b.week_start) : "This week"}</span></span>
      {q.error ? <span className="tower-matchup-note" role="alert">Couldn't load the league. Tap to try again.</span>
        : !b ? <span className="tower-matchup-note">Loading the lineup…</span>
        : game && sport === "football" ? (
          <FootballField compact picks={picks} home={{ id: who, name: b.names[who] ?? "Rep", pts: pts(who) }} away={opponent ? { id: opponent, name: b.names[opponent] ?? "Rep", pts: pts(opponent) } : null}
            byeNote={game.bye_target === null ? "Saturday Challenge · first week baseline" : byeOutcome(pts(who), game.bye_target) === "beaten" ? `Saturday Challenge · target ${game.bye_target} beaten` : `Saturday Challenge · beat ${game.bye_target}`} />
        ) : game && opponent ? (
          <span className="tower-matchup-score">
            <span className="tower-matchup-side"><b>{name(who)}</b><strong>{pts(who)}</strong></span>
            <span className="tower-matchup-vs">vs</span>
            <span className="tower-matchup-side"><b>{name(opponent)}</b><strong>{pts(opponent)}</strong></span>
          </span>
        ) : game ? (
          <span className="tower-matchup-bye">
            <b>Saturday Challenge</b>
            <span>{name(who)} · {pts(who)} pts</span>
            <span>{game.bye_target === null ? "First week — setting your baseline" : byeOutcome(pts(who), game.bye_target) === "beaten" ? `Target ${game.bye_target} beaten` : `Personal target: more than ${game.bye_target}`}</span>
          </span>
        ) : b.status === "none" ? <span className="tower-matchup-note">{b.eligible < 2 ? "The league starts when two sales reps are on the team." : "No games this week."}</span>
        : b.is_manager && sport === "football" && games[0] ? (<>
          <FootballField compact picks={picks} label="Game 1" home={{ id: games[0].home_user, name: b.names[games[0].home_user] ?? "Rep", pts: pts(games[0].home_user) }} away={{ id: games[0].away_user!, name: b.names[games[0].away_user!] ?? "Rep", pts: pts(games[0].away_user!) }} />
          <span className="tower-matchup-note">Game 1 of {games.length} this week{b.matchups.some((m) => !m.away_user) ? " · 1 bye" : ""}</span>
        </>)
        : b.is_manager ? <span className="tower-matchup-note">{games.length} {games.length === 1 ? "game" : "games"} this week{b.matchups.some((m) => !m.away_user) ? " · 1 bye" : ""}</span>
        : <span className="tower-matchup-note">You're not in this week's lineup.</span>}
      <span className="tower-matchup-cta">{cta} →</span>
    </Link>
  );
}
