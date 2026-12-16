import type { KeyboardEvent } from "react";
import helmets from "@/assets/league/helmets.webp";
import grills from "@/assets/league/helmet-grills.webp";
import { LOOKS, SPORTS, firstName, jerseys, type HelmetPicks, type Sport, type Team } from "@/lib/league/rules";

/** Football / Baseball look switch. A radio group: Tab reaches it, arrow keys or a tap change it. */
export function SportSwitch({ sport, onChange }: { sport: Sport; onChange: (s: Sport) => void }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = SPORTS[(SPORTS.indexOf(sport) + 1) % SPORTS.length]!;
    onChange(next);
    (e.currentTarget.querySelector(`[data-sport="${next}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Game view" className="league-switch" onKeyDown={onKey}>
      {SPORTS.map((s) => <button key={s} type="button" role="radio" data-sport={s} aria-checked={sport === s} tabIndex={sport === s ? 0 : -1} onClick={() => onChange(s)}>{LOOKS[s].name}</button>)}
    </div>
  );
}

const tilePos = (tile: number) => `${tile % 2 ? "100%" : "0%"} ${tile > 1 ? "100%" : "0%"}`;
/**
 * One tile of the 2×2 helmet atlas (each tile 360×260, facing right) with the face mask tinted on top through the
 * matching grill cut-out. Only the right-hand helmet is mirrored.
 */
export function Helmet({ team, flip }: { team: Team; flip?: boolean }) {
  const pos = tilePos(team.shell.tile);
  return (
    <span className="fb-helmet" aria-hidden data-shell={team.shell.key} data-grill={team.grill.key} style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <i className="fb-shell" style={{ backgroundImage: `url(${helmets})`, backgroundPosition: pos, ...(team.shell.filter ? { filter: team.shell.filter } : {}) }} />
      <i className="fb-grill" style={{ backgroundColor: team.grill.color, backgroundImage: `url(${grills})`, backgroundPosition: pos, maskImage: `url(${grills})`, maskPosition: pos }} />
    </span>
  );
}
const Ball = () => (
  <svg viewBox="0 0 60 36" className="fb-ball" aria-hidden>
    <ellipse cx="30" cy="18" rx="27" ry="15" fill="oklch(0.42 0.1 45)" stroke="oklch(0.25 0.06 45)" strokeWidth="2" />
    <path d="M18 18h24M22 14v8M26 14v8M30 14v8M34 14v8M38 14v8" stroke="oklch(0.97 0 0)" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export type FieldSide = { id: string; name: string; pts: number };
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
