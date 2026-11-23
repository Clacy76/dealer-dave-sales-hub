# Website chat analytics
- `website-chat.functions.ts` verifies platform_admin (aal2 in production) or `is_dealer_manager` as the caller before a privileged aggregate-only read scoped to the dealership; pages never authorize.
- Channel and input come only from tags on customer transcript entries (`entry`, `input`) written by `qrChatTurn`; untagged history is Unknown, never inferred.
- Website chat opens are `signage_scans` rows with entry='website_open' on the dealer's existing website sign, written only by the reviewed launcher via `/api/public/website-chat/open` (exact embed origin+dealer+sign, per-visit idempotent, rate-limited); scans and chat sessions never include them and no separate conversation stack exists. Gated until the extension is applied.
