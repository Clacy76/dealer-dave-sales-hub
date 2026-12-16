# Support tickets
- Tickets, replies, status and alerts change only through the `support_*` security-definer RPCs; the tables grant SELECT only, so reporter, store and the staff flag always come from the session and cannot be supplied by the browser.
- Reporter access needs both authorship and a still-active membership of the ticket's store; DealerIQ support access needs `platform_admin` on an aal2 session (`support_is_staff`). Teammates never see each other's tickets.
- `support_alerts` holds one row per recipient per event, which is the per-user read state and the offline catch-up; staff alert text carries only ticket number and store because the badge is readable before two-step.
- Live updates subscribe to the signed-in user's own `support_alerts` inserts once in `WorkspaceShell`; screens refetch through the RPCs rather than reading rows from the event.
- Database rules are verified by `tests/sql/support_local_test.sh` on a throwaway PostgreSQL (`SUPPORT_SQL_TEST=1`); update the fixture with any RPC or policy change.
