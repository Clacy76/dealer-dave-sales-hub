# Repair Sales card readiness and preserve admin-owned leads

## Verified review results
- **Printing: repaired in preview.** Salespeople get the existing Quick print sticker instead of a link to the restricted Print portal. Managers retain the portal. No permissions were widened.
- **Universal chat block: outdated finding.** Current vehicle QR and HiLine website readiness are enabled and the unconditional refusal is gone. Regular showroom QR readiness is still separately gated; no chat protections were changed. This is not a certification of published text or voice.
- **Team cards: confirmed defect.** Creating an unassigned managed card turns it off; linking its approved, verified salesperson does not turn it back on. The creation message nevertheless promises a ready QR. The live read found zero currently linked managed cards switched off, so no bulk correction is justified.
- **Admin-owned leads: confirmed defect.** A manager's rep list can omit the platform admin, causing the form to choose Unassigned. Current database checks also reject another caller's admin assignee. Eight existing admin-owned prospects lack an explicit active Sales staff row and are potentially affected; none were modified.

## 1. Make newly approved cards ready without reviving disabled cards
- Record whether a new unassigned card was waiting for its first verified salesperson link, separately from deliberate manual disabling.
- Activate only such a waiting card when the existing approved onboarding flow links the exact confirmed email to an eligible Sales rep; keep permanent card identity, printed QR and routing unchanged.
- Keep rejected, unverified, unassigned and deliberately disabled cards unavailable. Never link by name or grant additional roles.
- Read back the final saved card after automatic linking; say QR ready only when it is actually active and assigned. Otherwise show its real pending/off state.
- Do not bulk activate older cards. Review any legacy pending case individually because existing records do not distinguish intentional disabling from the insertion guard.

## 2. Preserve admin-owned leads when managers save
- Include verified eligible platform-admin identities in the manager's narrow Sales rep directory, without giving the manager platform-admin authority or exposing unrelated accounts.
- Distinguish an eligible assignment target from the calling user's access. Preserve the existing platform-admin MFA requirement for entering/managing Sales.
- Apply the same target validation to prospects and appointments, while keeping manager-only reassignment and rep access restrictions.
- Preserve the current assignment in forms even if its identity is absent from the loaded directory. Send an assignment update only when the manager deliberately changes it; require explicit confirmation before removing an assignee.
- Keep existing lead ownership, card routing and audit history unchanged. No compensating grants or automatic reassignment.

## Technical safeguards
- Validate proposed additive database changes in an approved isolated environment first; shared production is not the validation environment. Obtain that environment before applying migrations here.
- Use a pending-first-link state for cards with conservative defaults, not unconditional `active=true` in the linking function.
- Keep `diq_sales_role`'s caller-bound `aal2` access rule. Use a separate narrow eligibility helper for assignment targets, with restricted execution and no access-grant side effects.
- Update `diq_sales_directory`, prospect and appointment guards together; keep RLS, immutable identity rules, internal-only linking and audit writes authoritative.
- Prepare restorable definitions/rollback before an approved shared-backend application. Do not edit historical migrations.

## Acceptance checks before release
- Card created for a confirmed approved login → exact rep link → active public card → consented inquiry in that rep's own leads.
- Card created before signup → pending/off → exact verified approved signup → active; repeated linking is idempotent.
- Deliberately disabled, rejected, wrong-email and unverified cases stay off; duplicate names never determine identity.
- Explicit manager opens an admin-owned lead, changes only stage and saves → same assignee remains in read-back and admin's own list.
- Manager appointment edits preserve eligible admin ownership; explicit reassignment/unassignment is confirmed and audited.
- Reps cannot reassign; ordinary managers cannot promote themselves; platform admin without MFA remains denied.
- Run focused tests and authenticated browser flows with isolated fixtures, including denied paths. Never send real leads, emails, external calendar events or paid AI calls during verification.

## Current status and links
- **Owner access: ASSIGNED and preserved.** Existing owner session opened Richardson inventory; no grants, ownership or MFA settings changed.
- **Passed now:** 49 tests across six files; automatic build OK; real signed-in owner inventory/QR dialog; authenticated consultant-capability fixture in grid/list → generated quick-print label with loaded QR; direct portal still denied; zero browser runtime errors.
- **Not checked:** an actual separate salesperson session, physical printing, newly published chat/voice, or the proposed Sales write flows. Consultant permission behavior was simulated locally without changing grants.
- **Missing:** card first-link activation and complete admin-assignee safeguards. These two findings remain open pending this plan and isolated validation.
- **Deployment:** preview-only printing repair; no publication, database mutation, provider charge or customer message.
- Richardson inventory preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/c/9a8a1f4c-9214-4462-a0f4-74ce194f03f6/inventory
- Sales cards preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/sales/cards
- Sales leads preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/sales
- Existing live site (unchanged): https://newlook.dealeriq.co

Approval authorizes only these two Sales repairs and their isolated verification, not publication, blanket card activation, new admin grants or live customer test data.
