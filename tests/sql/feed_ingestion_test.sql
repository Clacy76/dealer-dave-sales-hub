-- Run in a transaction (rolls back). Owner of a dealership required in memberships.
begin;
select set_config('request.jwt.claims', json_build_object('sub', m.user_id, 'role','authenticated')::text, true), set_config('role','authenticated',true)
from memberships m where role='owner' limit 1;
-- 1. Managers cannot self-activate: expect "Activation requires owner approval"
-- update feed_sources set status='active' where ...;
-- 2. Owner approval activates, and approved feeds import as the approving owner
insert into feed_sources(dealership_id,name,provider,transport,mapping,status)
select dealership_id,'sqltest','custom','webhook_push','{"vin":"VIN"}','pending_approval' from memberships where user_id=auth.uid() and role='owner' limit 1;
select approve_feed_source(id) from feed_sources where name='sqltest';
reset role; select set_config('request.jwt.claims','',true);
select commit_feed_import((select id from feed_sources where name='sqltest'),'sqltest','abc','[{"row_number":2,"data":{"vin":"1HGCM82633A0SQLT1","stock_number":"SQLT1"}}]'::jsonb,'[]'::jsonb,1) is not null as imported;
select count(*) = 1 as vehicle_created from vehicles where stock_number='SQLT1';
-- 3. Browser roles cannot read credentials: feed_source_secrets has no grants for anon/authenticated
select not has_table_privilege('authenticated','public.feed_source_secrets','select') as secrets_hidden;
rollback;
