# DealerIQ Sales (internal CRM)
- Access = active `diq_sales_staff` row (rep/manager, granted only via audited aal2 `diq_sales_grant/revoke`), or implicit manager for the calling platform_admin in an aal2 session (`diq_sales_role`), so admins need no duplicate grant and tenant staff/shoppers never gain access.
- Reps see own prospects; only managers assign (enforced by `diq_sales_prospect_guard`). Timeline is append-only.
- Email drafts are never sent and appointments create no external events; Ask D.A.I.V.E. reads only RLS-visible prospect context and claims only `PITCH_POINTS`.
