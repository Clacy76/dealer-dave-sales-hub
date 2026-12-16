import type { KeyboardEvent } from "react";
import helmets from "@/assets/league/helmets.webp";
import grills from "@/assets/league/helmet-grills.webp";
import batting from "@/assets/league/batting-helmet.webp";
import gloss from "@/assets/league/batting-gloss.webp";
import { LOOKS, SPORTS, firstName, jerseys, type HelmetPicks, type Sport, type Team } from "@/lib/league/rules";

/** Manager-only game lock. Salespeople never receive this control. */
export function SportSwitch({ sport, onChange, disabled = false }: { sport: Sport; onChange: (s: Sport) => void; disabled?: boolean }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = SPORTS[(SPORTS.indexOf(sport) + 1) % SPORTS.length]!;
    onChange(next);
    (e.currentTarget.querySelector(`[data-sport="${next}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Manager game lock" className="league-switch" onKeyDown={onKey}>
      {SPORTS.map((s) => <button key={s} type="button" role="radio" data-sport={s} aria-checked={sport === s} tabIndex={sport === s ? 0 : -1} disabled={disabled} onClick={() => onChange(s)}>{LOOKS[s].name}</button>)}
    </div>
  );
}

const tilePos = (tile: number) => `${tile % 2 ? "100%" : "0%"} ${tile > 1 ? "100%" : "0%"}`;
/**
 * One tile of the 2×2 helmet atlas (each tile 360×260, facing right) with the face mask tinted on top through the
 * matching grill cut-out. Only the right-hand helmet is mirrored.
 */
export type FieldSide = { id: string; name: string; pts: number };
export function Helmet({ team, flip, sport = "football" }: { team: Team; flip?: boolean; sport?: Sport }) {
  const pos = tilePos(team.shell.tile);
  // The logo is un-mirrored inside a mirrored helmet so it never reads backwards.
  const logo = team.logo ? <img className="fb-logo" src={team.logo} alt="" draggable={false} style={flip ? { transform: "translate(-50%, -50%) scaleX(-1)" } : undefined} /> : null;
  if (sport === "baseball") return (
    <span className="fb-helmet bb-helmet" aria-hidden data-kind="baseball" data-shell={team.shell.key} data-choice={team.picked ? "saved" : "auto"} style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <i className="bb-shell" style={{ backgroundColor: team.shell.key === "white" ? "#f3f4f6" : team.shell.color, backgroundImage: `url(${batting})`, maskImage: `url(${batting})` }} />
      <i className="bb-gloss" style={{ backgroundImage: `url(${gloss})` }} />
      {logo}
    </span>
  );
  return (
    <span className="fb-helmet" aria-hidden data-kind="football" data-shell={team.shell.key} data-grill={team.grill.key} data-choice={team.picked ? "saved" : "auto"} style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <i className="fb-shell" style={{ backgroundImage: `url(${helmets})`, backgroundPosition: pos, ...(team.shell.filter ? { filter: team.shell.filter } : {}) }} />
      <i className="fb-grill" style={{ backgroundColor: team.grill.color, backgroundImage: `url(${grills})`, backgroundPosition: pos, maskImage: `url(${grills})`, maskPosition: pos }} />
      {logo}
    </span>
  );
}

/** A rep's saved helmet used as their profile mark beside their name on scoreboards and standings. */
export function ProfileHelmet({ id, sport, picks }: { id: string; sport: Sport; picks?: HelmetPicks }) {
  const [team] = jerseys(id, null, picks);
  return <span className="league-profile-helmet" data-profile-id={id}><Helmet team={team} sport={sport} /></span>;
}

const Baseball = () => (
  <svg viewBox="0 0 40 40" className="bb-ball" aria-hidden>
    <circle cx="20" cy="20" r="18" fill="oklch(0.97 0.01 90)" stroke="oklch(0.6 0.02 90)" strokeWidth="1.5" />
    <path d="M9 6c5 8 5 20 0 28M31 6c-5 8-5 20 0 28" fill="none" stroke="oklch(0.55 0.2 27)" strokeWidth="1.8" strokeDasharray="2.4 2.2" strokeLinecap="round" />
  </svg>
);
/**
 * Baseball look: the two batting helmets facing each other over the infield with the ball between them, the same
 * way the football helmets meet at midfield. Names and points sit under the art, clear of it.
 */
export function BattingDuel({ home, away, byeNote, label, compact, picks }: { home: FieldSide; away: FieldSide | null; byeNote?: string; label?: string; compact?: boolean; picks?: HelmetPicks }) {
  const [t1, t2] = jerseys(home.id, away?.id ?? null, picks);
  const text = away ? `${home.name} ${home.pts}, ${away.name} ${away.pts}` : `${home.name} ${home.pts}. ${byeNote ?? "Saturday Challenge"}`;
  return (
    <div className={`fb-game bb-game${compact ? " compact" : ""}`} role="img" aria-label={`${label ? `${label}: ` : ""}${text}`}>
      <div className="bb-infield">
        <span className="fb-mid">
          <Helmet team={t1} sport="baseball" />
          <Baseball />
          {away ? <Helmet team={t2} sport="baseball" flip /> : <em>{byeNote ?? "Saturday Challenge"}</em>}
        </span>
      </div>
      <div className="fb-score">
        <span style={{ borderColor: t1.shell.color }}><b>{compact ? firstName(home.name) : home.name}</b><strong>{home.pts}</strong></span>
        {away ? <span style={{ borderColor: t2.shell.color }}><strong>{away.pts}</strong><b>{compact ? firstName(away.name) : away.name}</b></span>
          : <span style={{ borderColor: "oklch(0.6 0.02 250)" }}><b>{byeNote ?? "Saturday Challenge"}</b></span>}
      </div>
    </div>
  );
}
const Ball = () => (
  <svg viewBox="0 0 60 36" className="fb-ball" aria-hidden>
    <ellipse cx="30" cy="18" rx="27" ry="15" fill="oklch(0.42 0.1 45)" stroke="oklch(0.25 0.06 45)" strokeWidth="2" />
    <path d="M18 18h24M22 14v8M26 14v8M30 14v8M34 14v8M38 14v8" stroke="oklch(0.97 0 0)" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/**
 * A drawn football field: striped turf, yard numbers, hash marks, each rep's end zone in their team colour, the
 * two helmets facing each other and the ball at midfield. Names and points sit under the field, clear of the art.
 */
export function FootballField({ home, away, byeNote, label, compact, picks }: { home: FieldSide; away: FieldSide | null; byeNote?: string; label?: string; compact?: boolean; picks?: HelmetPicks }) {
  const [t1, t2] = jerseys(home.id, away?.id ?? null, picks);
  const text = away ? `${home.name} ${home.pts}, ${away.name} ${away.pts}` : `${home.name} ${home.pts}. ${byeNote ?? "Saturday Challenge"}`;
  return (
    <div className={`fb-game${compact ? " compact" : ""}`} role="img" aria-label={`${label ? `${label}: ` : ""}${text}`}>
      <div className="fb-field">
        <span className="fb-zone" style={{ backgroundColor: t1.shell.color }}><span>{firstName(home.name)}</span></span>
        <span className="fb-turf">
          {[10, 20, 30, 40, 50, 40, 30, 20, 10].map((n, i) => <span key={i} className="fb-yard" style={{ left: `${(i + 1) * 10}%` }}><i>{n}</i><i>{n}</i></span>)}
          <span className="fb-mid">
            <Helmet team={t1} />
            <Ball />
            {away ? <Helmet team={t2} flip /> : <em>{byeNote ?? "Saturday Challenge"}</em>}
          </span>
        </span>
        <span className="fb-zone" style={{ backgroundColor: away ? t2.shell.color : "oklch(0.3 0.02 250)" }}><span>{away ? firstName(away.name) : "Bye"}</span></span>
      </div>
      <div className="fb-score">
        <span style={{ borderColor: t1.shell.color }}><b>{compact ? firstName(home.name) : home.name}</b><strong>{home.pts}</strong></span>
        {away ? <span style={{ borderColor: t2.shell.color }}><strong>{away.pts}</strong><b>{compact ? firstName(away.name) : away.name}</b></span>
          : <span style={{ borderColor: "oklch(0.6 0.02 250)" }}><b>{byeNote ?? "Saturday Challenge"}</b></span>}
      </div>
    </div>
  );
}
