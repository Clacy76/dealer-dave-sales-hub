-- Rollback-only rule checks for leads, conversations, deals and lenders (synthetic data).
create temp table r(t text, ok boolean);
grant all on r to authenticated;
-- a synthetic consultant in the QA dealership (rolled back)
insert into memberships(dealership_id,user_id,role,active) values ('077a4da7-9852-494c-963e-b9d923346e0d','00000000-0000-4000-8000-0000000000c1','consultant',true);
select set_config('role','authenticated',true);
-- owner creates lead, conversation, deal, pencil
select set_config('request.jwt.claims','{"sub":"4a508e6d-3ed0-4925-aeb5-a5e884668d4f","role":"authenticated"}',true);
insert into customers(id,dealership_id,first_name,created_by) values ('00000000-0000-4000-8000-00000000aa01','077a4da7-9852-494c-963e-b9d923346e0d','Test','4a508e6d-3ed0-4925-aeb5-a5e884668d4f');
insert into conversations(id,dealership_id,customer_id,created_by,handler) values ('00000000-0000-4000-8000-00000000bb01','077a4da7-9852-494c-963e-b9d923346e0d','00000000-0000-4000-8000-00000000aa01','4a508e6d-3ed0-4925-aeb5-a5e884668d4f','dave');
update conversations set handler='staff' where id='00000000-0000-4000-8000-00000000bb01';
insert into r select 'takeover recorded', exists(select 1 from conversation_messages where conversation_id='00000000-0000-4000-8000-00000000bb01' and kind='system') and (select taken_over_by is not null from conversations where id='00000000-0000-4000-8000-00000000bb01');
insert into r select 'takeover audited', exists(select 1 from audit_events where entity_id='00000000-0000-4000-8000-00000000bb01');
do $$ begin insert into conversation_messages(dealership_id,conversation_id,kind,body,author_id) values ('077a4da7-9852-494c-963e-b9d923346e0d','00000000-0000-4000-8000-00000000bb01','dave','fake','4a508e6d-3ed0-4925-aeb5-a5e884668d4f'); insert into r values ('staff cannot forge Dave messages', false);
exception when others then insert into r values ('staff cannot forge Dave messages', true); end $$;
insert into deals(id,dealership_id,customer_id,created_by) values ('00000000-0000-4000-8000-00000000dd01','077a4da7-9852-494c-963e-b9d923346e0d','00000000-0000-4000-8000-00000000aa01','4a508e6d-3ed0-4925-aeb5-a5e884668d4f');
insert into deal_pencils(id,dealership_id,deal_id,label,inputs,results,created_by) values ('00000000-0000-4000-8000-00000000ee01','077a4da7-9852-494c-963e-b9d923346e0d','00000000-0000-4000-8000-00000000dd01','P1','{}','{}','4a508e6d-3ed0-4925-aeb5-a5e884668d4f');
do $$ begin update deals set status='approved' where id='00000000-0000-4000-8000-00000000dd01'; insert into r values ('cannot approve before submission', false);
exception when others then insert into r values ('cannot approve before submission', true); end $$;
update deals set status='pending_approval', submitted_pencil_id='00000000-0000-4000-8000-00000000ee01' where id='00000000-0000-4000-8000-00000000dd01';
do $$ begin insert into deal_pencils(dealership_id,deal_id,label,inputs,results,created_by) values ('077a4da7-9852-494c-963e-b9d923346e0d','00000000-0000-4000-8000-00000000dd01','P2','{}','{}','4a508e6d-3ed0-4925-aeb5-a5e884668d4f'); insert into r values ('pencils locked while pending', false);
exception when others then insert into r values ('pencils locked while pending', true); end $$;
-- consultant tries to approve
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}',true);
insert into r select 'consultant cannot see unassigned lead', not exists(select 1 from customers where id='00000000-0000-4000-8000-00000000aa01');
insert into r select 'consultant cannot see that deal', not exists(select 1 from deals where id='00000000-0000-4000-8000-00000000dd01');
do $$ begin insert into lenders(dealership_id,name,created_by) values ('077a4da7-9852-494c-963e-b9d923346e0d','X','00000000-0000-4000-8000-0000000000c1'); insert into r values ('consultant cannot add lenders', false);
exception when others then insert into r values ('consultant cannot add lenders', true); end $$;
-- owner approves
select set_config('request.jwt.claims','{"sub":"4a508e6d-3ed0-4925-aeb5-a5e884668d4f","role":"authenticated"}',true);
update deals set status='approved' where id='00000000-0000-4000-8000-00000000dd01';
insert into r select 'manager approval locks the submitted pencil', (select approved_pencil_id='00000000-0000-4000-8000-00000000ee01' and decided_by is not null from deals where id='00000000-0000-4000-8000-00000000dd01');
do $$ begin insert into lenders(dealership_id,name,created_by,integration_status) values ('077a4da7-9852-494c-963e-b9d923346e0d','X','4a508e6d-3ed0-4925-aeb5-a5e884668d4f','live'); insert into r values ('lender cannot be marked live', false);
exception when others then insert into r values ('lender cannot be marked live', true); end $$;
do $$ begin insert into customers(dealership_id,first_name,created_by) values ('579152dc-8686-460f-be85-16e9c61a6128','X','00000000-0000-4000-8000-0000000000c1'); insert into r values ('cannot write into another dealership', false);
exception when others then insert into r values ('cannot write into another dealership', true); end $$;
reset role;
-- Raising rolls back everything and prints the results.
do $$ begin raise exception 'RESULTS: %', (select string_agg(t||'='||ok, '; ') from r); end $$;
