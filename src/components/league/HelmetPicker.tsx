import { toast } from "sonner";
import { useSaveHelmet } from "@/lib/league/locker";
import { GRILLS, SHELLS, jerseys, type HelmetPicks } from "@/lib/league/rules";
import { Helmet } from "./Football";

/** The signed-in person's own helmet: shell colour and face-mask (grill) colour. Looks only; it never touches a score. */
export function HelmetPicker({ dealershipId, userId, picks }: { dealershipId: string; userId: string; picks: HelmetPicks }) {
  const save = useSaveHelmet(dealershipId);
  const [team] = jerseys(userId, null, picks);
  const choose = (shell: string, grill: string) => { save(userId, { shell, grill }).catch(() => toast.error("Couldn't save your helmet. Nothing was changed.")); };
  return (
    <section className="league-helmet" aria-label="My helmet">
      <div className="league-helmet-art"><Helmet team={team} /></div>
      <div className="league-helmet-pick">
        <h2>My Helmet</h2>
        <p>{team.picked ? "Your pick shows on your game in the Football look, for you, your opponent and your managers." : "This color was assigned automatically. Pick your own helmet and grill."}</p>
        <fieldset>
          <legend>Helmet color</legend>
          <div className="league-swatches">{SHELLS.map((c) => (
            <label key={c.key} title={c.name}><input type="radio" name="league-shell" checked={team.shell.key === c.key} onChange={() => choose(c.key, team.grill.key)} />
              <span style={{ backgroundColor: c.key === "white" ? "#f3f4f6" : c.color }} aria-hidden /><b>{c.name}</b></label>))}</div>
        </fieldset>
        <fieldset>
          <legend>Grill color</legend>
          <div className="league-swatches">{GRILLS.map((c) => (
            <label key={c.key} title={c.name}><input type="radio" name="league-grill" checked={team.grill.key === c.key} onChange={() => choose(team.shell.key, c.key)} />
              <span style={{ backgroundColor: c.color }} aria-hidden /><b>{c.name}</b></label>))}</div>
        </fieldset>
      </div>
    </section>
  );
}
