# Academy
- Academy integration: `src/lib/academy/catalog.json` is a titles-and-deep-links index generated from Academy's module registry (Academy stays source of truth for content, quizzes, progress, certificates); AI training suggestions are filtered through `keepRealLessons` so only real Academy courses are shown, and no progress is displayed until Academy exposes an authorized interface.
