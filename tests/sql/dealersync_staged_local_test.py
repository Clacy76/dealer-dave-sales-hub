"""Disposable local PostgreSQL tests only. No network, credentials, real CSV or shared backend.
Requires an isolated PostgreSQL socket at /tmp/dealersync-pg on port 55440.
"""
from pathlib import Path
import subprocess
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parents[2]
CMD = ['psql', '-h', '/tmp/dealersync-pg', '-p', '55440', '-U', 'lovable', '-d', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1', '-At']
def sql(text):
    result = subprocess.run(CMD, input=text, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()

def rejected(text):
    try:
        sql(text)
    except RuntimeError:
        return True
    return False

sql('''
CREATE SCHEMA auth;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TYPE public.dealership_role AS ENUM ('owner','sales_manager');
CREATE TABLE public.dealerships(id uuid PRIMARY KEY);
CREATE TABLE public.memberships(user_id uuid,dealership_id uuid,active boolean,role public.dealership_role);
CREATE TABLE public.inventory_imports(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,dealership_id uuid,actor_id uuid,action text,entity text,entity_id text,details jsonb);
CREATE TABLE public.vehicles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dealership_id uuid,vin text);
CREATE TABLE public.feed_sources(id uuid PRIMARY KEY,dealership_id uuid,location_id uuid,transport text,format text,import_mode text,status text,approved_by uuid,mapping jsonb DEFAULT '{}',updated_at timestamptz DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION public.has_dealership_role(_user_id uuid,_dealership_id uuid,_roles public.dealership_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=_user_id AND dealership_id=_dealership_id AND active AND role=ANY(_roles)) $$;
CREATE FUNCTION public.can_edit_inventory(_user_id uuid,_dealership_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.has_dealership_role(_user_id,_dealership_id,ARRAY['owner']::public.dealership_role[]) $$;
CREATE FUNCTION public.commit_inventory_import(_dealership_id uuid,_location_id uuid,_file_name text,_file_sha256 text,_mode text,_mapping jsonb,_rows jsonb,_errors jsonb,_total_rows integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE i uuid; BEGIN INSERT INTO inventory_imports DEFAULT VALUES RETURNING id INTO i; RETURN i; END $$;
''')
sql((ROOT/'docs/remediation/04-dealersync-staged-feed.sql').read_text())
D='00000000-0000-4000-8000-000000000001'
S='00000000-0000-4000-8000-000000000002'
O='00000000-0000-4000-8000-000000000003'
H='a'*64
sql(f"INSERT INTO dealerships VALUES('{D}'); INSERT INTO memberships VALUES('{O}','{D}',true,'owner'); INSERT INTO feed_sources(id,dealership_id,transport,format,import_mode,status,approved_by) VALUES('{S}','{D}','webhook_push','csv','snapshot','active','{O}');")
save=f"SELECT public.save_feed_source_activation('{S}','DealerSync','HiLineMotors','dealersync-dealeriq.csv','csv','[\"DealerID\",\"VIN\",\"Stock\",\"Year\",\"Make\",\"Model\"]','{H}','{{\"vin\":\"VIN\",\"stock_number\":\"Stock\",\"year\":\"Year\",\"make\":\"Make\",\"model\":\"Model\"}}','',1,20,true,true,false);"
assert rejected(f"SET request.jwt.claim.sub='{D}'; {save}")
print('PASS non-owner cannot save mapping review')
assert sql(f"SET request.jwt.claim.sub='{O}'; {save} SELECT active FROM feed_source_activation WHERE source_id='{S}';").endswith('f')
print('PASS owner mapping review remains inactive')
sql(f"SELECT public.set_feed_source_activation_active('{S}',true,'{O}');")
path=f"{D}/{S}/daily-0001/{H}.csv"
reserve=f"SELECT * FROM public.reserve_feed_delivery('{S}','daily-0001','{H}',100,'{path}',now())"
first=sql(f"SELECT id FROM ({reserve}) q;")
assert sql(f"SELECT id FROM ({reserve}) q;")==first
assert sql(f"SELECT id FROM public.reserve_feed_delivery('{S}','different-delivery','{H}',100,'{D}/{S}/different-delivery/{H}.csv',now());")==first
assert sql(f"SELECT count(*) FROM feed_delivery_receipts;")=='1'
assert rejected(f"SELECT public.reserve_feed_delivery('{S}','daily-0001','{'b'*64}',100,'{D}/{S}/daily-0001/{'b'*64}.csv',now());")
print('PASS same delivery and same content are idempotent; reused id with new bytes is rejected')
sql(f"SELECT public.finalize_feed_delivery('{first}','{H}',100);")
def claim(_):
    return sql(f"SELECT coalesce(lease_token::text,'') FROM public.claim_feed_delivery('{first}');")
with ThreadPoolExecutor(max_workers=8) as pool:
    claims=list(pool.map(claim,range(8)))
winners=[x for x in claims if x]
assert len(winners)==1,claims
lease=winners[0]
print('PASS eight competing workers produce one processing lease')
sql(f"SELECT public.commit_staged_feed_delivery('{first}','{lease}','[{{\"row_number\":2,\"data\":{{}}}}]','[]',1,'{{}}');")
assert sql("SELECT count(*) FROM inventory_imports;")=='1'
assert rejected(f"SELECT public.commit_staged_feed_delivery('{first}','{lease}','[]','[]',0,'{{}}');")
assert sql("SELECT count(*) FROM inventory_imports;")=='1'
assert sql(f"SELECT status FROM ({reserve}) q;")=='imported'
print('PASS import and receipt commit atomically once; replay cannot duplicate import')

H2='c'*64
path2=f"{D}/{S}/daily-0002/{H2}.csv"
second=sql(f"SELECT id FROM public.reserve_feed_delivery('{S}','daily-0002','{H2}',100,'{path2}',now());")
sql(f"SELECT public.finalize_feed_delivery('{second}','{H2}',100);")
lease2=sql(f"SELECT lease_token FROM public.claim_feed_delivery('{second}');")
sql(f"SELECT public.hold_feed_delivery('{second}','{lease2}','Mixed dealer rows','{{}}');")
assert rejected(f"SELECT public.commit_staged_feed_delivery('{second}','{lease2}','[]','[]',0,'{{}}');")
assert sql("SELECT count(*) FROM inventory_imports;")=='1'
assert sql(f"SELECT status FROM public.reserve_feed_delivery('{S}','daily-0002','{H2}',100,'{path2}',now());")=='held'
print('PASS held validation cannot commit or retry into inventory')

H3='d'*64
path3=f"{D}/{S}/daily-0003/{H3}.csv"
third=sql(f"SELECT id FROM public.reserve_feed_delivery('{S}','daily-0003','{H3}',100,'{path3}',now());")
sql(f"SELECT public.finalize_feed_delivery('{third}','{H3}',100);")
lease3=sql(f"SELECT lease_token FROM public.claim_feed_delivery('{third}');")
sql(f"SELECT public.fail_feed_delivery('{third}','{lease3}','temporary');")
assert sql(f"SELECT status FROM feed_delivery_receipts WHERE id='{third}';")=='stored'
assert sql(f"SELECT coalesce(lease_token::text,'') FROM public.claim_feed_delivery('{third}');")==''
sql(f"UPDATE feed_delivery_receipts SET retry_after=now()-interval '1 second' WHERE id='{third}';")
new_lease=sql(f"SELECT lease_token FROM public.claim_feed_delivery('{third}');")
assert new_lease and new_lease!=lease3
assert rejected(f"SELECT public.hold_feed_delivery('{third}','{lease3}','stale worker','{{}}');")
print('PASS transient retry is deferred and stale worker is fenced')
D2='00000000-0000-4000-8000-000000000011'
S2='00000000-0000-4000-8000-000000000012'
H4='e'*64
sql(f"INSERT INTO dealerships VALUES('{D2}'); INSERT INTO memberships VALUES('{O}','{D2}',true,'owner'); INSERT INTO feed_sources(id,dealership_id,transport,format,import_mode,status,approved_by) VALUES('{S2}','{D2}','webhook_push','xml','snapshot','active','{O}');")
save_xml=f"SELECT public.save_feed_source_activation('{S2}','vAuto','TEST-ROOFTOP-A','authorized-sample.xml','xml','[\"DealerID\",\"VIN\",\"Stock\",\"Year\",\"Make\",\"Model\"]','{H4}','{{\"vin\":\"VIN\",\"stock_number\":\"Stock\",\"year\":\"Year\",\"make\":\"Make\",\"model\":\"Model\"}}','',1,20,true,true,true);"
assert sql(f"SET request.jwt.claim.sub='{O}'; {save_xml} SELECT active FROM feed_source_activation WHERE source_id='{S2}';").endswith('f')
sql(f"SELECT public.set_feed_source_activation_active('{S2}',true,'{O}');")
xml_path=f"{D2}/{S2}/vauto-test-0001/{H4}.xml"
xml_receipt=sql(f"SELECT id FROM public.reserve_feed_delivery('{S2}','vauto-test-0001','{H4}',100,'{xml_path}',now());")
assert xml_receipt and xml_receipt!=first
assert rejected(f"SELECT public.reserve_feed_delivery('{S2}','vauto-test-0002','{'f'*64}',100,'{D2}/{S2}/vauto-test-0002/{'f'*64}.csv',now());")
assert sql(f"SELECT dealership_id FROM feed_delivery_receipts WHERE id='{xml_receipt}';")==D2
print('PASS separate rooftop XML source stays inactive after mapping and reserves only format-matched private bytes')
assert sql("SELECT count(*) FROM vehicles;")=='0'
print('PASS synthetic vehicles untouched; shared backend and real inventory never accessed')
print('All isolated DealerSync/vAuto staging SQL scenarios passed.')
