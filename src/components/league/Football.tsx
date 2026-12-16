import type { KeyboardEvent } from "react";
import { LOOKS, SPORTS, firstName, jerseys, type Sport } from "@/lib/league/rules";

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

function Helmet({ color, flip }: { color: string; flip?: boolean }) {
  return (
    <svg viewBox="0 0 120 100" className="fb-helmet" style={flip ? { transform: "scaleX(-1)" } : undefined} aria-hidden>
      <path d="M12 58C12 26 36 8 64 8c28 0 44 20 44 42 0 8-4 12-10 12H74l-4 18c-1 6-6 10-12 10H34C22 90 12 78 12 58Z" fill={color} stroke="oklch(0 0 0 / 0.45)" strokeWidth="2" />
      <path d="M30 20c16-10 40-12 60 0" stroke="oklch(1 0 0 / 0.9)" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M22 44c4-14 14-22 28-26" stroke="oklch(1 0 0 / 0.35)" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="44" cy="62" r="7" fill="oklch(0 0 0 / 0.4)" />
      <path d="M74 62h38M72 74h42M70 86h34M112 62l2 12-10 12M92 62l-2 24" stroke="oklch(0.93 0 0)" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
 * A drawn football field: striped turf, yard numbers, hash marks, each rep's end zone in their colour, two
 * facing helmets and the ball at midfield. Decoration plus the same two scores the board shows.
 */
export function FootballField({ home, away, byeNote, label, compact }: { home: FieldSide; away: FieldSide | null; byeNote?: string; label?: string; compact?: boolean }) {
  const [c1, c2] = jerseys(home.id, away?.id ?? null);
  const text = away ? `${home.name} ${home.pts}, ${away.name} ${away.pts}` : `${home.name} ${home.pts}. ${byeNote ?? "Saturday Challenge"}`;
  return (
    <div className={`fb-field${compact ? " compact" : ""}`} role="img" aria-label={`${label ? `${label}: ` : ""}${text}`}>
      <span className="fb-zone" style={{ background: c1 }}><span>{firstName(home.name)}</span></span>
      <span className="fb-turf">
        {[10, 20, 30, 40, 50, 40, 30, 20, 10].map((n, i) => <span key={i} className="fb-yard" style={{ left: `${(i + 1) * 10}%` }}><i>{n}</i><i>{n}</i></span>)}
        <span className="fb-mid">
          <span className="fb-side"><Helmet color={c1} /><strong>{home.pts}</strong></span>
          <Ball />
          <span className="fb-side">{away ? <><Helmet color={c2} flip /><strong>{away.pts}</strong></> : <em>{byeNote ?? "Saturday Challenge"}</em>}</span>
        </span>
      </span>
      <span className="fb-zone" style={{ background: away ? c2 : "oklch(0.3 0.02 250)" }}><span>{away ? firstName(away.name) : "Bye"}</span></span>
    </div>
  );
}
