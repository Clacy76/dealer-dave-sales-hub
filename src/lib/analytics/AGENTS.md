# Website chat analytics
- `website-chat.functions.ts` verifies platform_admin (aal2 in production) or `is_dealer_manager` as the caller before a privileged aggregate-only read scoped to the dealership; pages never authorize.
- Channel and input come only from tags on customer transcript entries (`entry`, `input`) written by `qrChatTurn`; untagged history is Unknown, never inferred.
