# Demo isolation
- Demo inventory and journeys live only in per-user/per-dealership sessionStorage, never shared tables or server functions; owner status comes from existing RLS-visible membership.
- QR payloads use reserved demo.invalid and local scan simulation; no real public resolver, lead capture, provider send or financial submission.
- Named demo fixtures use model-specific generated illustrations labeled synthetic; owned concept artwork belongs only to its explicitly fictional concept fixture. This registry is demo-only and never supplies live inventory photos.
- Canonical fixture images are reconstructed on session restore; shared demo photo rendering supplies loading/error fallback and never maps synthetic concept artwork to real named models.- Public /try reuses the same browser-only demo with a random per-visitor trial id and 24h expiry (localStorage); no server calls or shared-table writes, so no server guard or backend isolation is needed.
