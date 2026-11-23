# Website chat analytics
- `website-chat.functions.ts` verifies platform_admin (aal2 in production) or `is_dealer_manager` as the caller before a privileged aggregate-only read scoped to the dealership; pages never authorize.
- Channel and input come only from tags on customer transcript entries (`entry`, `input`) written by `qrChatTurn`; untagged history is Unknown, never inferred.
- Website chat opens come only from the reviewed launcher calling `/api/public/website-chat/open` (exact embed origin+dealer, per-visit idempotent RPC, per-dealer rate limit) into dealership/day aggregates; never derived from or relabeled as chat sessions, and gated off until its storage is applied.
