"""Synthetic proposal tests on disposable socket only. Never uses managed PG environment."""
import subprocess,json
from pathlib import Path
CMD=['psql','-h','/tmp/hiline-photo-socket','-p','55441','-U','lovable','-d','postgres','-X','-v','ON_ERROR_STOP=1','-At']
def sql(s):
 r=subprocess.run(CMD,input=s,text=True,capture_output=True)
 if r.returncode: raise RuntimeError(r.stderr)
 return r.stdout.strip()
def rejected(s):
 r=subprocess.run(CMD,input=s,text=True,capture_output=True)
 assert r.returncode!=0,'Expected SQL rejection'
dealer='18e41ad9-fe06-407b-9533-d02c7c1830b9'; owner='00000000-0000-4000-8000-000000000001'
def uid(n):return '00000000-0000-4000-8000-'+str(n).zfill(12)
sql("""CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT null::uuid $$;
CREATE TYPE public.dealership_role AS ENUM('owner');
CREATE TABLE public.dealerships(id uuid PRIMARY KEY);
CREATE TABLE public.vehicles(id uuid PRIMARY KEY,dealership_id uuid,status text);
CREATE TABLE public.vehicle_photos(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dealership_id uuid,vehicle_id uuid,storage_path text UNIQUE,position integer,approved boolean,uploaded_by uuid,caption text);
CREATE TABLE storage.objects(bucket_id text,name text,metadata jsonb);
CREATE FUNCTION public.has_dealership_role(uuid,uuid,public.dealership_role[]) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='00000000-0000-4000-8000-000000000001'::uuid AND $2='18e41ad9-fe06-407b-9533-d02c7c1830b9'::uuid $$;""")
sql(Path('docs/remediation/05-hiline-photo-intake.sql').read_text())
sql(f"INSERT INTO public.dealerships VALUES('{dealer}'); INSERT INTO public.vehicles SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'{dealer}','available' FROM generate_series(2,234)n;")
a=sql(f"INSERT INTO public.photo_transfer_authorizations(rights_reference,verified_by,expires_at,requests_per_second,byte_budget,active) VALUES('SYNTHETIC RIGHTS ONLY','{owner}',now()+interval '1 day',1,3000000000,true) RETURNING id;").splitlines()[0]
items=[dict(vehicleId=uid(n),sourceHash=hex(n)[2:].zfill(64),ordinal=0) for n in range(2,5)]
manifest=dict(dealershipId=dealer,providerDealerId='HiLineMotors',host='images.dealersync.com',phase='canary',csvHash='a'*64,authorizationId=a,confirmation='APPROVE 3 COVER TEST',items=items)
def create(m,who=owner):return f"SELECT public.photo_transfer_create('{who}','{json.dumps(m)}'::jsonb);"
rejected(create(manifest,uid(99))); print('PASS wrong owner blocked')
rejected(create({**manifest,'dealershipId':uid(90)})); print('PASS cross-dealer blocked')
rejected(create({**manifest,'confirmation':'APPROVE 233 COVERS'})); print('PASS wrong phase confirmation blocked')
j=json.loads(sql(create(manifest)))['jobId']; assert json.loads(sql(create(manifest)))['jobId']==j; print('PASS job creation idempotent')
claims=[]
for index in range(3):
 c=json.loads(sql(f"SELECT public.photo_transfer_claim('{owner}','{j}');")); claims.append(c)
 assert c['state']=='leased'
 assert json.loads(sql(f"SELECT public.photo_transfer_claim('{owner}','{j}');"))['state']=='busy'
 r={k:c[k] for k in ('jobId','itemId','leaseToken')}; r.update(contentHash='b'*64,width=32,height=32,bytes=100,sanitizer='pillow-rgb-jpeg-v1')
 p=json.loads(sql(f"SELECT public.photo_transfer_prepare('{owner}','{json.dumps(r)}'::jsonb);"))
 rejected(f"SELECT public.photo_transfer_commit('{owner}','{c['itemId']}','{c['leaseToken']}');")
 sql(f"INSERT INTO storage.objects VALUES('vehicle-photos','{p['path']}','{{\"size\":100,\"mimetype\":\"image/jpeg\"}}');")
 result=json.loads(sql(f"SELECT public.photo_transfer_commit('{owner}','{c['itemId']}','{c['leaseToken']}');")); assert result['state']=='committed_private'
 assert json.loads(sql(f"SELECT public.photo_transfer_commit('{owner}','{c['itemId']}','{c['leaseToken']}');"))['state']=='already_committed'
assert sql('SELECT count(*) FROM public.vehicle_photos;')=='3'; assert sql('SELECT count(*) FROM public.vehicle_photos WHERE approved;')=='0'
print('PASS serialized claims, object-required commit, exactly three private covers, replay no duplicate')
sql(f"SELECT public.photo_transfer_review('{owner}','{j}');"); assert sql('SELECT count(*) FROM public.vehicle_photos WHERE approved;')=='3'; print('PASS explicit display review')
sql(f"UPDATE public.photo_transfer_authorizations SET active=false WHERE id='{a}';")
rejected(f"SELECT public.photo_transfer_claim('{owner}','{j}');"); assert json.loads(sql(f"SELECT public.photo_transfer_status('{owner}','{j}');"))['state']=='complete'; print('PASS revocation blocks writes but allows status')
assert sql("SELECT has_function_privilege('authenticated','public.photo_transfer_commit(uuid,uuid,uuid)','EXECUTE');")=='f'; print('PASS direct client commit denied')
print('9 isolated SQL scenario groups passed')
