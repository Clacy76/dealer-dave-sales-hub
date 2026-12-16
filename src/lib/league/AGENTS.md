# Baseball Sales League
- Postgres is the authority: `league_board` (read, already filtered per caller), `league_finalize_week`, `league_record_entry`, `league_void_entry`; the four `league_*` tables have read-only RLS and no direct writes, so a rep can never change a score.
- Lineup = active `consultant` memberships; weeks are Monday–Sunday in `dealerships.timezone`; the current week is scheduled once on first read (`league_ensure_week`), so nothing needs a cron job.
- `pairings` in `rules.ts` mirrors SQL `league_pairings` exactly (circle method, bye = roster[round mod n]); change both together and re-compare, because tests only cover the TypeScript copy.
- Scores are computed live from existing records (appointments, customers sold/lost, acknowledged web-chat handoffs, verified card shoppers) and frozen into `league_scores` only at finalization, which takes a row lock so repeated or concurrent requests are idempotent.
- Activity with no connected source (connected calls, qualifying CSI) enters only through audited manager entries with a unique source reference; never invent a live source or fake data.
- Point values live in the SQL `league_week_stats` and in `POINTS`/`LEGEND`; keep them equal.
- Football and Baseball are looks only (`LOOKS` in `rules.ts`, `Football.tsx`): both render the same `league_board` rows, so a new look adds labels and drawing, never a query, table or scoring path. The choice is per person and dealership (`sport.ts`: device copy plus `profiles.ui_prefs.leagueSport`, newest timestamp wins).

- Football helmets are the owner's artwork in `src/assets/league/helmets.webp` (2×2 atlas, 360×260 tiles: crimson, blue, gold, emerald, all facing right), shown by `background-size: 200% 200%`; `jerseys()` picks each rep's tile and end-zone colour from their id, only the right-hand helmet is mirrored, and names and points render under the field, never over the art.
