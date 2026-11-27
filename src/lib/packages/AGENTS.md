# Packages
- Tenant packages: `dealership_packages` (missing row = premium) + `src/lib/packages/packages.ts`; DB CHECK and `BASE_ASSIGNMENT_ENABLED=false` lock Independent Base until every premium route/server action enforces entitlements server-side, so no tenant can be downgraded or hidden-button-gated early.
