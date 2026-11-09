# Feed comparisons
- Shadow comparison is an offline pure operation over same-dealer normalized snapshots; its local CLI never fetches or writes inventory, and a match never authorizes release.
- Saved feed mappings reject unsupported targets, vanished source headers and New/Used-to-status instead of silently dropping them; condition and availability remain independent.