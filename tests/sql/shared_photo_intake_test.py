"""Run only against the explicitly named disposable socket, never managed PG settings."""
import json
import subprocess
from pathlib import Path

CMD = ['psql', '-h', '/tmp/photo-provision-socket', '-p', '55442', '-U', 'lovable', '-d', 'postgres', '-X', '-At', '-v', 'ON_ERROR_STOP=1']
def sql(text):
    result = subprocess.run(CMD, input=text, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()
def reject(text):
    result = subprocess.run(CMD, input=text, text=True, capture_output=True)
    assert result.returncode != 0, 'Unsafe operation unexpectedly succeeded'

dealer = '18e41ad9-fe06-407b-9533-d02c7c1830b9'
owner = '00000000-0000-4000-8000-000000000001'
def uid(n): return '00000000-0000-4000-8000-' + str(n).zfill(12)
sql("""CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TYPE public.dealership_role AS ENUM('owner');
CREATE TABLE dealerships(id uuid PRIMARY KEY);
CREATE TABLE inventory_imports(id uuid PRIMARY KEY);
CREATE TABLE feed_sources(id uuid PRIMARY KEY,dealership_id uuid);
CREATE TABLE feed_source_activation(source_id uuid,photos_authorized boolean,provider_dealer_id text);
CREATE TABLE vehicles(id uuid PRIMARY KEY,dealership_id uuid,status text,vin text,stock_number text);
CREATE TABLE vehicle_photos(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dealership_id uuid,vehicle_id uuid,storage_path text UNIQUE,position integer,approved boolean,uploaded_by uuid,caption text);
CREATE TABLE storage.objects(bucket_id text,name text,metadata jsonb);
CREATE FUNCTION has_dealership_role(uuid,uuid,dealership_role[]) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='00000000-0000-4000-8000-000000000001'::uuid AND $2='18e41ad9-fe06-407b-9533-d02c7c1830b9'::uuid $$;
""")
migration = Path('docs/remediation/07_shared_photo_intake.sql').read_text()
sql(migration)
sql(migration)
assert sql("SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('feed_delivery_receipts','photo_transfer_authorizations','photo_transfer_jobs','photo_transfer_items','photo_transfer_events') AND relrowsecurity;") == '5'
print('PASS additive reapplication and all five RLS tables')
sql(f"INSERT INTO dealerships VALUES('{dealer}'); INSERT INTO feed_sources VALUES('{uid(90)}','{dealer}'); INSERT INTO feed_source_activation VALUES('{uid(90)}',true,'HiLineMotors');")
for n in range(2,5):
    sql(f"INSERT INTO vehicles VALUES('{uid(n)}','{dealer}','available','VIN{n}','STOCK{n}');")
a = sql(f"INSERT INTO photo_transfer_authorizations(dealership_id,rights_reference,verified_by,expires_at,requests_per_second,byte_budget,active) VALUES('{dealer}','SYNTHETIC ONLY','{owner}',now()+interval '1 day',1,1000,true) RETURNING id;").splitlines()[0]
items = [dict(vehicleId=uid(n),sourceHash=hex(n)[2:].zfill(64),ordinal=0) for n in range(2,5)]
m = dict(dealershipId=dealer,providerDealerId='HiLineMotors',host='images.dealersync.com',phase='canary',csvHash='a'*64,authorizationId=a,confirmation='APPROVE 3 COVER TEST',items=items)
def create(manifest, who=owner): return f"SELECT photo_transfer_create('{who}','{json.dumps(manifest)}'::jsonb);"
reject(create(m))
print('PASS unverified CSV receipt cannot authorize photos')
proof = [dict(**i,vin=f'VIN{n}',stock=f'STOCK{n}') for i,n in zip(items,range(2,5))]
review = json.dumps(dict(photoIdentityVerified=True,photoItems=proof))
sql(f"INSERT INTO feed_delivery_receipts(source_id,dealership_id,delivery_id,content_sha256,bytes,object_path,source_modified_at,status,review) VALUES('{uid(90)}','{dealer}','fixture-001','{'a'*64}',100,'fixture',now(),'held','{review}');")
reject(create(m, uid(99)))
reject(create({**m, 'dealershipId': uid(99)}))
reject(create({**m, 'items': [items[0]]*3}))
print('PASS owner, tenant and exactly three distinct canary vehicles')
sql(f"UPDATE vehicles SET vin='OTHER' WHERE id='{uid(2)}';")
reject(create(m))
sql(f"UPDATE vehicles SET vin='VIN2' WHERE id='{uid(2)}';")
print('PASS independent VIN/stock readback rejects UUID-only identity')
j = json.loads(sql(create(m)))['jobId']
assert json.loads(sql(create(m)))['jobId'] == j
print('PASS create replay returns the same job')
for _ in range(3):
    c = json.loads(sql(f"SELECT photo_transfer_claim('{owner}','{j}');"))
    assert c['state'] == 'leased'
    assert json.loads(sql(f"SELECT photo_transfer_claim('{owner}','{j}');"))['state'] == 'busy'
    r = {k:c[k] for k in ('jobId','itemId','leaseToken')}
    r.update(contentHash='b'*64,width=32,height=32,bytes=100,sanitizer='pillow-rgb-jpeg-v1')
    reject(f"SELECT photo_transfer_prepare('{owner}','{json.dumps({**r,'leaseToken':None})}');")
    p = json.loads(sql(f"SELECT photo_transfer_prepare('{owner}','{json.dumps(r)}');"))
    reject(f"SELECT photo_transfer_commit('{owner}','{c['itemId']}',null);")
    reject(f"SELECT photo_transfer_commit('{owner}','{c['itemId']}','{c['leaseToken']}');")
    sql(f"INSERT INTO storage.objects VALUES('vehicle-photos','{p['path']}','{{\"size\":100,\"mimetype\":\"image/jpeg\"}}');")
    assert json.loads(sql(f"SELECT photo_transfer_commit('{owner}','{c['itemId']}','{c['leaseToken']}');"))['state'] == 'committed_private'
    assert json.loads(sql(f"SELECT photo_transfer_commit('{owner}','{c['itemId']}','{c['leaseToken']}');"))['state'] == 'already_committed'
assert sql('SELECT count(*) FROM vehicle_photos;') == '3'
assert sql('SELECT count(*) FROM vehicle_photos WHERE approved;') == '0'
print('PASS serialized claims, null lease denial, object-required commit and replay')
sql(f"SELECT photo_transfer_review('{owner}','{j}');")
assert sql('SELECT count(*) FROM vehicle_photos WHERE approved;') == '3'
print('PASS explicit display approval required')
assert sql("SELECT has_function_privilege('authenticated','photo_transfer_commit(uuid,uuid,uuid)','EXECUTE');") == 'f'
reject("SET ROLE authenticated; INSERT INTO photo_transfer_jobs DEFAULT VALUES;")
assert sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{uid(99)}'; SELECT count(*) FROM photo_transfer_jobs;").splitlines()[-1] == '0'
assert sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{owner}'; SELECT count(*) FROM photo_transfer_jobs;").splitlines()[-1] == '1'
print('PASS client writes/RPC denied and owner-only RLS readback')
sql(f"UPDATE photo_transfer_authorizations SET active=false WHERE id='{a}';")
reject(f"SELECT photo_transfer_claim('{owner}','{j}');")
assert json.loads(sql(f"SELECT photo_transfer_status('{owner}','{j}');"))['state'] == 'complete'
print('PASS revocation stops writes while status remains readable')