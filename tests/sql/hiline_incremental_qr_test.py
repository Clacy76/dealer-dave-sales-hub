from pathlib import Path
import subprocess
cmd=['psql','-X','-At','-h','/tmp/hiline-qr/socket','-p','55446','-U','lovable','-d','postgres','-v','ON_ERROR_STOP=1']
def sql(s):
 r=subprocess.run(cmd,input=s,text=True,capture_output=True)
 if r.returncode: raise RuntimeError(r.stderr)
 return r.stdout.strip()
sql('''CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TYPE dealership_role AS ENUM('owner','sales_manager','consultant','inventory_staff');
CREATE TABLE dealerships(id uuid PRIMARY KEY,name text,deleted_at timestamptz); CREATE TABLE locations(id uuid PRIMARY KEY,dealership_id uuid);
CREATE TABLE audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
CREATE FUNCTION has_dealership_role(uuid,uuid,dealership_role[]) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='00000000-0000-4000-8000-000000000001'::uuid AND $2='18e41ad9-fe06-407b-9533-d02c7c1830b9'::uuid $$;
CREATE FUNCTION is_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 IN('00000000-0000-4000-8000-000000000001'::uuid,'00000000-0000-4000-8000-000000000002'::uuid) AND $2='18e41ad9-fe06-407b-9533-d02c7c1830b9'::uuid $$;
CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION dealership_is_active(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM dealerships WHERE id=$1 AND deleted_at IS NULL) $$;''')
sql(Path('drizzle/migrations/0002_phase2_inventory.sql').read_text().split('-- Private photo storage policies')[0])
sql(Path('drizzle/migrations/0003_inventory_print_portal.sql').read_text().split('CREATE POLICY print_assets_read')[0])
native=Path('drizzle/migrations/0080_hiline_native_print_destinations.sql').read_text().split('CREATE OR REPLACE FUNCTION public.resolve_vehicle_qr')[0];sql(native)
sql("INSERT INTO dealerships VALUES('18e41ad9-fe06-407b-9533-d02c7c1830b9','SYNTHETIC HiLine',null); SET request.jwt.claim.sub='00000000-0000-4000-8000-000000000001'; INSERT INTO print_connections(dealership_id,external_dealer_id,allowed_origin,path_pattern,provenance) VALUES('18e41ad9-fe06-407b-9533-d02c7c1830b9','18e41ad9-fe06-407b-9533-d02c7c1830b9','https://newlook.dealeriq.co','/v/{vehicle_id}','fixture'); INSERT INTO vehicles(dealership_id,vin,stock_number,public_visible) VALUES('18e41ad9-fe06-407b-9533-d02c7c1830b9','1HGCM82633A004352','OLD',true);")
sql(Path('docs/implementation/hiline-incremental-qr.sql').read_text());sql(Path('docs/implementation/hiline-identity-guard.sql').read_text())
d='18e41ad9-fe06-407b-9533-d02c7c1830b9';owner='00000000-0000-4000-8000-000000000001'
def run(s):return sql(f"SET request.jwt.claim.sub='{owner}';"+s).splitlines()[-1]
old=run("select id::text||'|'||public_token||'|'||created_at::text from vehicles where stock_number='OLD'")
rows='[{"data":{"vin":"1hgcm82633a004352","stock_number":"OLD"}},{"data":{"vin":"2T1BURHE0JC123456","stock_number":"NEW"}}]'
for n in range(2):run(f"select commit_inventory_import('{d}',null,'fixture','hash','upsert','{{}}','{rows}','[]',2)")
assert run('select count(*) from vehicles')=='2'
assert run("select id::text||'|'||public_token||'|'||created_at::text from vehicles where stock_number='OLD'")==old
assert run("select count(*) from vehicles where stock_number='OLD' and sticker_arrival_at is null")=='1'
assert run("select count(*) from vehicles where stock_number='NEW' and sticker_arrival_at is not null and not public_visible")=='1'
assert run('select count(*) from vehicle_destinations')=='0'
run("update vehicles set public_visible=true where stock_number='OLD'");assert run('select count(*) from vehicle_destinations')=='1'
run("update vehicles set public_visible=true where stock_number='NEW'");assert run('select count(*) from vehicle_destinations')=='2'
run("update vehicles set public_visible=true where stock_number='NEW'");assert run('select count(*) from vehicle_destinations')=='2'
print('PASS replay preserves identity/token/creation, baseline not new, new hidden until explicit public approval, native mapping idempotent')
run("update vehicles set status='hidden' where stock_number='NEW'");assert run(f"select count(*) from sticker_queue('{d}')")=='1'
assert run(f"select print_mapping_safe('{d}',public_token,'https://newlook.dealeriq.co/v/'||public_token) from vehicles where stock_number='NEW'")=='f'
print('PASS hidden eligibility loss blocks mapping safety and queue')
# restore fixture solely in isolated DB
run("update vehicles set status='available' where stock_number='NEW'")
run(f"insert into print_template_versions(dealership_id,version,name,state,config) values('{d}',1,'fixture','published','{{\"kind\":\"sticker\",\"width\":100,\"height\":80,\"qrSize\":20,\"qrX\":5,\"qrY\":5}}')")
j=run(f"select create_print_job('{d}',(select id from print_template_versions),array[(select id from vehicles where stock_number='NEW')],'production','pdf','{{}}')")
assert run(f"select count(*) from sticker_queue('{d}') where generated_at is not null")=='0'
run(f"select record_sticker_output('{j}','generated')");run(f"select record_sticker_output('{j}','generated')")
assert run('select count(*) from sticker_output_events')=='1'
assert run(f"select count(*) from sticker_queue('{d}') where generated_at is not null and printed_at is null")=='1'
run(f"select record_sticker_output('{j}','printed')");assert run(f"select count(*) from sticker_queue('{d}') where printed_at is not null")=='1'
run(f"select record_sticker_output('{j}','confirmation_reversed')");assert run(f"select count(*) from sticker_queue('{d}') where printed_at is not null")=='0'
print('PASS durable output events distinguish request/generated/physical confirmation/reversal and dedupe retries')
for statement in [f"SET request.jwt.claim.sub='00000000-0000-4000-8000-000000000099';select sticker_queue('{d}')",f"SET request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';select record_sticker_output('{j}','generated')","SET ROLE authenticated;insert into sticker_output_events default values"]:
 r=subprocess.run(cmd,input=statement,text=True,capture_output=True);assert r.returncode!=0
print('PASS cross-tenant queue, consultant writes and direct event writes denied')

try:
 run(f"insert into vehicles(dealership_id,vin,stock_number) values('{d}','1HG CM82633A004352','REPLAY-DUP')")
 raise AssertionError("Canonical duplicate accepted")
except RuntimeError:
 print("PASS canonical duplicate fails closed without merging records")
