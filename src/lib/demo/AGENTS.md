# Demo isolation
- Demo inventory and journeys live only in per-user/per-dealership sessionStorage, never shared tables or server functions; owner status comes from existing RLS-visible membership.
- QR payloads use reserved demo.invalid and local scan simulation; no real public resolver, lead capture, provider send or financial submission.
- Named vehicle fixtures without exact permitted photographs show Photo unavailable; owned concept artwork belongs only to its explicitly fictional concept fixture.
- Canonical fixture images are reconstructed on session restore; shared demo photo rendering supplies loading/error fallback and never maps synthetic concept artwork to real named models.