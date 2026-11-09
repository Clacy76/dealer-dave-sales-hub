# Visible dashboard AI portraits

Dashboard → **Your AI Team**, immediately following the vehicle spotlight. Always expanded, no directory step required. Sidebar remains secondary.

Portrait actions verified as the signed-in owner:
- Dave (first, larger): opens existing `/d/$dealershipId/dave` studio directly. Label **Studio ready · Live paused** distinguishes working configuration from blocked customer launch.
- Closer: directly opens Sales Copilot in the existing assistant panel.
- Relay: directly opens BDC Agent in the existing assistant panel.
- Desk: directly opens Desk Manager; owner/manager only.
- Marketing: directly opens existing `/d/$dealershipId/marketing` (salespeople use `/c/$dealershipId/marketing`). Draft-only, no automatic publishing.

Disabled Dave Follow-Up is excluded from the actionable dashboard row; its directory entry still explains disabled dispatch. No service/finance specialist was invented. Salesperson row follows existing roles: Closer, Relay and Marketing, with no manager-only Dave Studio or Desk. Commercial entitlements, quotas and spend controls remain unconfigured as documented previously; no limits or safety gates changed.

No existing identity images were found. New matching illustrated portrait placeholders explicitly say **Illustrated AI identities · Not real staff**; these are fictional characters, not employee or real-person likenesses. Original sheet plus cropped assets are stored in `src/assets/ai-*`.

Verified fully loaded QA dashboard Day/Night, circular image loads, all five direct portrait actions, mobile horizontal scrolling and marketing click, anonymous denial; no horizontal page overflow or runtime page errors. 13 role/status/authorization/proposal tests passed; build OK. Dedicated salesperson/manager live-account checks remain unavailable; role filtering has unit coverage and server authorization is unchanged. No customer mutations, publication or legacy changes.

Evidence: `docs/ai-team/portrait-screenshots/`. Changes: `AiTeam.tsx`, `src/styles.css`, both dashboard index routes, `team.ts`/`team.test.ts`, assistant `AGENTS.md`, roadmap and fictional portrait assets.