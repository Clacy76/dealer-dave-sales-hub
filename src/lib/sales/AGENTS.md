# DealerIQ Sales (internal CRM)
- Access = active `diq_sales_staff` row (rep/manager), granted only via aal2 platform-admin `diq_sales_grant/revoke` RPCs (audited); separate from dealership memberships so tenant staff/shoppers never gain access.
- Reps see own prospects; only managers assign (enforced by `diq_sales_prospect_guard`). Timeline is append-only.
- Email drafts are never sent and appointments create no external events; Ask D.A.I.V.E. reads only RLS-visible prospect context and claims only `PITCH_POINTS`.
