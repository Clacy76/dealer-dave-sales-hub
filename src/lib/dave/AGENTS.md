# Dave (customer-facing agent)
- Per-dealer config lives in `dave_agent_versions` (draft editable; published/archived immutable; one published per dealer; rollback = republish archived). Writes only via manager-checked server fns in `agent.functions.ts`.
- Road-to-sale logic is pure in `road.ts`: rule-based extraction of only customer-stated facts, stage choice (skip answered/declined, re-ask once, human → handoff), base replies from templates + real inventory; AI may only reword and `safeRewrite` rejects added numbers/financing/booking claims.
- Sandbox handoffs create `[TEST]` leads/conversations and request handoff through the existing trigger; follow-up enrollment only with stated consent and an active cadence. Customer QR still routes to legacy DealerIQ until owner approves.
- Voice is an adapter (`voice.server.ts`); disabled unless ELEVENLABS_API_KEY exists.
