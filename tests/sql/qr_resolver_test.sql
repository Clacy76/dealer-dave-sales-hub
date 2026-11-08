-- Run inside a transaction and roll back. Expects at least one vehicle without a verified destination.
begin;
select set_config('request.jwt.claim.role','anon',true);
-- unknown or malformed tokens return nothing and record nothing
select count(*) = 0 as unknown_token_empty from public.resolve_vehicle_qr('../admin');
-- an unmapped vehicle returns no target (fallback) and records one scan
with v as (select public_token, id from public.vehicles limit 1)
select (select target_url from public.resolve_vehicle_qr((select public_token from v),'sqltest')) is null as unmapped_no_target;
-- separate statement so the scan inserted above is visible
select count(*) = 1 as scan_recorded from public.qr_scans where source='sqltest';
rollback;
