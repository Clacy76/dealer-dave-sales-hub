"""Run against disposable localhost PostgreSQL ONLY; no shared credentials or records."""
from pathlib import Path
import subprocess
ROOT=Path(__file__).resolve().parents[2]
BASE=['psql','-h','/tmp/remediation-pg','-p','55439','-U','lovable','-X','-v','ON_ERROR_STOP=1','-At']
def run(db,text):
 r=subprocess.run(BASE+['-d',db],input=text,text=True,capture_output=True)
 if r.returncode: raise RuntimeError(r.stderr)
 return r.stdout.strip()
run('postgres','CREATE DATABASE inquiry_remediation;')
def sql(text): return run('inquiry_remediation',text)
sql('''CREATE TABLE vehicles(id uuid PRIMARY KEY,dealership_id uuid,public_visible boolean,status text,missing_since timestamptz,last_seen_at timestamptz);
CREATE TABLE customers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dealership_id uuid,first_name text,email text,phone text,source text,inquiry_source text,vehicle_id uuid,created_by uuid,contact_consent_at timestamptz,qr_sign_id uuid,qr_campaign text,qr_placement text,assigned_to uuid);
CREATE TABLE conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dealership_id uuid,customer_id uuid,channel text,handler text,created_by uuid,assigned_to uuid,handoff_status text,handoff_reason text);
CREATE TABLE signage_signs(id uuid PRIMARY KEY,token text,journey text,campaign text,placement text);
CREATE TABLE dave_qr_settings(dealership_id uuid,service_trade_enabled boolean,inventory_max_age_hours integer);
CREATE TABLE dave_qr_chats(id uuid PRIMARY KEY,dealership_id uuid,sign_id uuid,secret_hash text,expires_at timestamptz,revoked_at timestamptz,test boolean,conversation_id uuid,customer_id uuid,transcript jsonb,facts jsonb);
CREATE TABLE memberships(user_id uuid,dealership_id uuid,active boolean,role text,created_at timestamptz);
CREATE TABLE conversation_messages(dealership_id uuid,conversation_id uuid,kind text,body text,author_id uuid);
CREATE TABLE audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
CREATE FUNCTION dave_qr_context(text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
''')
sql((ROOT/'docs/remediation/02-inquiry-vehicle.sql').read_text())
D='00000000-0000-0000-0000-000000000001'; S='00000000-0000-0000-0000-000000000002'; A='00000000-0000-0000-0000-00000000000a'; B='00000000-0000-0000-0000-00000000000b'
sql(f"INSERT INTO vehicles VALUES('{A}','{D}',true,'available',NULL,now()),('{B}','{D}',true,'available',NULL,now()); INSERT INTO signage_signs VALUES('{S}','sign','showroom','TEST Local','local'); INSERT INTO dave_qr_settings VALUES('{D}',false,48); INSERT INTO memberships VALUES('{D}','{D}',true,'owner',now());")
def submit(number,vehicle,phone='5551234567'):
 secret=str(number)*64
 cid=f'00000000-0000-0000-0000-{number:012d}'
 sql(f"INSERT INTO dave_qr_chats VALUES('{cid}','{D}','{S}',encode(sha256(convert_to('{secret}','UTF8')),'hex'),now()+interval '1 hour',NULL,true,NULL,NULL,'[]','{{}}');")
 import json
 data=json.dumps({'consent':True,'name':'Local','email':'local@example.invalid','phone':phone,'vehicleId':vehicle})
 return secret,sql(f"SELECT dave_qr_submit('{secret}','{data}'::jsonb);")
first,_=submit(3,A); second,_=submit(4,B,'(555) 123-4567')
assert sql('SELECT count(*) FROM customers;')=='1'
assert sql('SELECT count(*) FROM conversations;')=='2'
assert sql('SELECT vehicle_id FROM customers;')==A
assert sql(f"SELECT vehicle_id FROM conversations WHERE id=(SELECT conversation_id FROM dave_qr_chats WHERE secret_hash=encode(sha256(convert_to('{second}','UTF8')),'hex'));")==B
assert sql("SELECT count(*) FROM conversations WHERE handoff_status='requested';")=='2'
print('PASS A→B same contact: one customer, A preserved, separate B FK and requested handoff')
sql(f"SELECT dave_qr_submit('{second}','{{}}');")
assert sql('SELECT count(*) FROM conversations;')=='2'
print('PASS same chat retry creates no duplicate inquiry')
third,_=submit(5,None)
assert sql('SELECT count(*) FROM conversations WHERE vehicle_id IS NULL;')=='1'
print('PASS no vehicle inquiry never inherits A')
sql(f"UPDATE vehicles SET status='sold' WHERE id='{B}';")
try: submit(6,B)
except RuntimeError: pass
else: raise AssertionError('Sold vehicle accepted')
assert sql('SELECT count(*) FROM conversations;')=='3'
print('PASS sold B rejected without handoff/customer mutation')
try: sql(f"INSERT INTO conversations(dealership_id,vehicle_id) VALUES(gen_random_uuid(),'{A}');")
except RuntimeError: pass
else: raise AssertionError('Cross-dealer vehicle allowed')
print('PASS cross-dealer inquiry FK guard')
print('All local inquiry SQL cases passed; application RLS/role flow still requires isolated staging.')