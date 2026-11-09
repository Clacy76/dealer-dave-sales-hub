# Role-specific workspace boundary — unapplied backend work

Prepared November 9, 2026. No shared database migration or role assignment performed.

## Implemented in preview
- Consultant navigation, quick actions and full workspace omit deal desking and pencils.
- Direct deal and print pages reject unauthorized membership roles before mounting their contents.
- Inventory-only staff have Inventory Manager, inventory, import and sticker tools, not customer management.
- Inventory-only default dashboard resolves to the Inventory Manager workspace.
- Deal-scenario assistant and any agent requesting deal focus recheck manager authority on the server.

## Blocking database work
The current dealership enum contains owner, sales_manager, consultant and inventory_staff only. GM, GSM and finance manager are not distinct assignable roles. Do not give finance staff sales_manager merely to bypass this limitation.

Existing direct Data API policies permit customer-visible deal/pencil/trade access and member-visible print snapshots. UI gates and server-function checks do not narrow those policies. Full role security is therefore NOT COMPLETE.

After isolated-backend approval, propose and validate:
1. Independently assignable GM, GSM, sales manager, finance manager and inventory manager capabilities; retain existing role compatibility, owner-only grants, tenant/location boundaries.
2. Replace broad deal select/insert/update, pencil select/insert and trade policies with management-only policies. Review deal documents, stipulations and settings sibling paths. Keep immutable pencils and approval/audit triggers.
3. Provide a separate minimal sales-progress projection if salespeople need status; never expose pencil inputs/results or trades for badges.
4. Limit print snapshots/configuration to authorized inventory/management users. Keep connection verification/publishing manager-owned; inventory staff print existing saved templates.
5. Test each role with actual independent accounts, cross-tenant reads/writes, direct API calls and unauthorized AI calls.

No live security-completion claim is justified until this work is approved and verified in isolation.