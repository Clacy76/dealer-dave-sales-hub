<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Dealership data isolation is enforced in Postgres RLS via security-definer helpers (`is_member`, `has_dealership_role`, `has_role`); never rely on hidden navigation for access control.
- Platform roles live in `user_roles`; dealership roles live in `memberships` (per dealership/location). Never store roles on profiles.
- Privileged multi-row writes (create dealership, accept invitation) go through security-definer RPCs that validate `auth.uid()`.
- Unbuilt modules render `ModulePlaceholder` with their phase/status from `src/lib/modules.ts`; never present a planned feature as working.
- Authenticated pages live under `src/routes/_authenticated` with `ssr: false` because the session is browser-held.
- Dealership workspace is `/d/$dealershipId`, consultant workspace is `/c/$dealershipId`, platform admin is `/admin`.
