# DealerIQ Platform — Capability Audit (read-only, 8 Nov 2026)

Evidence: route files in `src/routes`, migrations `drizzle/migrations/0000–0006`, `src/lib/modules.ts`, live record counts, and the automated test run (6 files, 33 tests passed). There are no server API routes (`src/routes/api` does not exist) and no scheduled jobs.

## Status by area

| Area | Status | Evidence |
|---|---|---|
| Inventory: manual entry, CSV upload with mapping, preview, error download, import history | Working | `d.$dealershipId.inventory.*` routes, `src/lib/inventory/csv.ts`, `commit_inventory_import` database function; 3 imports and 4 vehicles stored |
| Inventory feeds: API, scheduled CSV, XML, FTP/SFTP | Missing | No server routes, no scheduler and no XML/FTP code. "Integrations" page is a placeholder marked Needs Configuration |
| QR stickers: designer, 3 starter designs, colors, fonts, logo, Avery/custom sheets, single-label PDFs, PNG/SVG QR, print history | Working (in software) | `print.tsx`, `DesignStudio.tsx`, `src/lib/print/*`; 6 template versions and 10 print jobs saved |
| Production QR printing | Blocked | 0 trusted connections and 0 verified vehicle destinations. Needs real existing DealerIQ vehicle links. Physical printing (HP, Epson, M220) and phone scanning have not been tested |
| Window addendum line items and totals | Working | `vehicle_addendum_items`, `addendum.ts`, copied into the saved print record |
| Digital business cards | Planned (placeholder) | Only a `card` entry in `modules.ts`; no table or page |
| Dealer isolation | Working | Row-level security on every table using `is_member` / `has_dealership_role` / `has_role` (29 references); SQL isolation tests in `tests/sql/` |
| Roles and super-admin | Working | Dealership roles in `memberships`; 1 platform admin in `user_roles`; `/admin` page |
| Invitations | Partial | A shareable link works; no email is sent because no sender domain is set up |
| Dave agent: tools and actions | Missing | No AI calls, no conversation tables, no embeddable widget |
| Leads, conversations, follow-up, appointments | Planned (placeholders) | Shown by the `m.$module` placeholder; no tables. Only a `lead_routing` setting exists on dealerships |
| Financing, credit applications, rebates, trade-in, deal desk | Missing / Planned | No tables or calculations |
| Academy integration | Missing | Placeholder marked Needs Configuration. Academy parser ideas were only reused as patterns; there is no live connection |
| Marketplace integrations | Missing | No code or plan entry |
| Password reset | Missing | No reset page found in earlier audit |

## Security and migration readiness
- Done: row-level security and grants, server-checked print authorization (`create_print_job`), private photo storage, saved records that cannot be edited afterwards, and an audit log.
- Not ready for app.dealeriq.co: never published, no domain configured, no live data migration plan carried out, no email sender, no password reset, and no destination mapping. A security scan has not been run in this audit.
- Test data: the 2 dealerships include one synthetic QA dealership that must be removed before go-live.

## Recommended next steps (if approved)
1. Add a password reset page and an email sender for invitations.
2. Get a real DealerIQ vehicle link export to unblock production QR printing, then do a physical test print and a phone scan test.
3. Run a security scan and remove the QA dealership before migration.
4. Choose the next module: digital business cards (Phase 5) or an authorized DealerIQ/Academy inventory sync.
