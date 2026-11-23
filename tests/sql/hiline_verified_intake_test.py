"""Explicit disposable socket ONLY; never uses managed PG environment variables.
Initialize a throwaway local cluster at /tmp/hiline-fixture/socket:55461 before running.
"""
import json, os, subprocess
from pathlib import Path
CMD=['psql','-h','/tmp/hiline-fixture/socket','-p','55461','-U','fixture','-d','postgres','-X','-Atq','-v','ON_ERROR_STOP=1']
def q(sql,ok=True):
 r=subprocess.run(CMD,input=sql,text=True,capture_output=True,env={'PATH':os.environ['PATH']})
 assert (r.returncode==0)==ok,r.stderr
 return r.stdout.strip()
def uid(n):return f'00000000-0000-4000-8000-{n:012d}'
D='18e41ad9-fe06-407b-9533-d02c7c1830b9'; SIGN='8024f169ea109987e14907f0eb65a5a2'; A=uid(1); B=uid(2); OWNER=uid(3); REP=uid(4); OTHER=uid(5); V='478afec8180147ba'
def as_user(sql,user=A,role='authenticated',ok=True):return q(f"SET test.uid='{user}'; SET test.role='{role}'; SET ROLE {role}; "+sql,ok)
def initialize():
 q('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS auth CASCADE; DROP SCHEMA IF EXISTS extensions CASCADE;')
 q("DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;")
 q('''CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
 GRANT USAGE ON SCHEMA public,auth,extensions TO anon,authenticated,service_role;
 CREATE FUNCTION public.gen_random_bytes(integer) RETURNS bytea LANGUAGE sql AS $$ SELECT extensions.gen_random_bytes($1) $$;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('test.role',true) $$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,is_anonymous boolean default false);
 CREATE TYPE dealership_role AS ENUM('owner','sales_manager','consultant','inventory_staff');
 CREATE TABLE dealerships(id uuid PRIMARY KEY,name text,logo_url text);
 CREATE TABLE memberships(dealership_id uuid,user_id uuid,role dealership_role,active boolean,created_at timestamptz default now());
 CREATE FUNCTION has_dealership_role(u uuid,d uuid,r dealership_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=u AND dealership_id=d AND active AND role=ANY(r)) $$;
 CREATE FUNCTION is_member(u uuid,d uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=u AND dealership_id=d AND active) $$;
 CREATE TABLE audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
 CREATE TABLE vehicles(id uuid PRIMARY KEY,dealership_id uuid,public_token text,year integer,make text,model text,trim_level text,body_style text,vin text,stock_number text,engine text,drivetrain text,fuel_type text,public_visible boolean,status text,missing_since timestamptz,last_seen_at timestamptz,price numeric,mileage integer,condition text,specs_verified boolean);
 CREATE TABLE signage_destinations(id uuid PRIMARY KEY,dealership_id uuid,kind text,approved boolean,url text,card_id uuid);
 CREATE TABLE signage_signs(id uuid PRIMARY KEY,dealership_id uuid,token text,active boolean,assigned_to uuid,internal_dave boolean default false,destination_id uuid,name text,campaign text,placement text);
 CREATE TABLE feed_sources(dealership_id uuid,status text,last_success_at timestamptz);
 CREATE TABLE vehicle_photos(id uuid PRIMARY KEY,dealership_id uuid,vehicle_id uuid,approved boolean,position integer,storage_path text);
 ''')
 q(Path('drizzle/migrations/0009_crm_deals_lenders.sql').read_text().split('create table public.dealer_deal_settings')[0])
 q(Path('drizzle/migrations/0010_conversation_touch_fix.sql').read_text())
 q('ALTER TABLE customers ADD COLUMN contact_consent_at timestamptz;')
 # Apply actual existing handoff/claim contracts, without unrelated task/appointment modules.
 sql=Path('drizzle/migrations/0013_consultant_dashboard.sql').read_text();q(sql.split('create table public.conversation_reads')[0]);q(sql[sql.index('-- Handoff lifecycle'):])
 q(Path('drizzle/migrations/0014_claim_flag.sql').read_text())
 q(Path('drizzle/migrations/0035_dealer_dave_public_qr_foundation.sql').read_text())
 q(Path('drizzle/migrations/0037_dave_qr_photo_permission.sql').read_text());q(Path('drizzle/migrations/0088_qr_submit_no_customer_attach.sql').read_text())
 q(Path('docs/remediation/10-verified-sign-chat-binding.sql').read_text());q(Path('docs/remediation/11-hiline-website-intake.sql').read_text())
 q(f"INSERT INTO dealerships VALUES('{D}','Hi Line Motors',NULL),('{uid(200)}','Other dealer',NULL); INSERT INTO auth.users VALUES('{A}','pat@example.test',now(),false),('{B}','other@example.test',now(),false),('{uid(6)}','unverified@example.test',NULL,false),('{uid(7)}','anon@example.test',now(),true); INSERT INTO memberships VALUES('{D}','{OWNER}','owner',true,now()),('{D}','{REP}','consultant',true,now()),('{uid(200)}','{OTHER}','owner',true,now());")
 q(f"SET test.uid='{OWNER}'; INSERT INTO signage_destinations(id,dealership_id,kind,approved,internal_dave) VALUES('{uid(21)}','{D}','dave',true,true); INSERT INTO signage_signs(id,dealership_id,token,active,destination_id,name,campaign,placement) VALUES('{uid(22)}','{D}','{SIGN}',true,'{uid(21)}','Showroom','website','website'); INSERT INTO dave_qr_settings(dealership_id,enabled,test_only) VALUES('{D}',true,false); INSERT INTO vehicles(id,dealership_id,public_token,year,make,model,body_style,public_visible,status,last_seen_at,price) VALUES('{uid(30)}','{D}','{V}',2020,'Fixture','SUV','SUV',true,'available',now(),24900),('{uid(31)}','{uid(200)}','1111111111111111',2020,'Other','SUV','SUV',true,'available',now(),20000),('{uid(32)}','{D}','2222222222222222',2020,'Hidden','SUV','SUV',false,'available',now(),20000),('{uid(33)}','{D}','3333333333333333',2020,'Stale','SUV','SUV',true,'available',now()-interval '10 days',20000);")
def start(contact=None,vehicle=V,user=A,ok=True):
 contact=contact if contact is not None else {'name':'Pat','phone':'+12145550123','consent':True}
 return as_user(f"SELECT dave_qr_hiline_start({('NULL' if vehicle is None else chr(39)+vehicle+chr(39))},'{json.dumps(contact)}');",user=user,ok=ok)
def run():
 initialize()
 for contact in [{'name':'Pat','consent':True},{'name':'Pat','phone':'abc','consent':True},{'name':'Pat','phone':'+12145550123','consent':False}]:start(contact,ok=False)
 for user in [uid(6),uid(7)]:start(user=user,ok=False)
 for vehicle in ['1111111111111111','2222222222222222','3333333333333333']:start(vehicle=vehicle,ok=False)
 r=json.loads(start());secret=r['secret'];assert r['selectedVehicleToken']==V
 assert q('SELECT count(*) FROM customers')=='1';assert q('SELECT count(*) FROM conversations')=='1'
 assert q("SELECT facts->>'phoneVerified' FROM dave_qr_chats")=='false'
 assert as_user(f"SELECT dave_qr_verified_access('{secret}');",user=B)=='f'
 as_user(f"SELECT dave_qr_inventory('{secret}');",user=B,ok=False);as_user(f"SELECT dave_qr_inventory('{secret}');",role='anon',user='',ok=False)
 r2=json.loads(start());assert r2['secret']!=secret;assert q('SELECT count(*) FROM customers')=='1';assert q('SELECT count(*) FROM conversations')=='1';secret=r2['secret'];assert r2['queued'] is False
 request=uid(1000);resp={'reply':'Current SUV listed at $24,900.','inventory':{'vehicles':[]}}
 as_user(f"SELECT dave_qr_turn('{secret}','{request}','I am looking for an SUV','{{\"text\":\"SUV\"}}');")
 for _ in range(2):as_user(f"SELECT dave_qr_hiline_finish_turn('{secret}','{request}','Current SUV listed at $24,900.','{json.dumps(resp)}');",role='service_role',user='')
 assert q('SELECT count(*) FROM conversation_messages WHERE qr_request_id IS NOT NULL')=='2'
 conv=q('SELECT id FROM conversations')
 assert as_user('SELECT count(*) FROM customers;',user=OWNER)=='1';assert as_user('SELECT count(*) FROM conversations;',user=OWNER)=='1';assert as_user('SELECT count(*) FROM conversation_messages;',user=OWNER)=='4'
 assert as_user('SELECT count(*) FROM customers;',user=OTHER)=='0';assert as_user('SELECT count(*) FROM conversations;',user=OTHER)=='0';assert as_user('SELECT count(*) FROM conversation_messages;',user=OTHER)=='0';assert as_user('SELECT count(*) FROM conversations;',user=A)=='0'
 assert as_user('SELECT count(*) FROM conversations;',user=REP)=='0'
 as_user(f"UPDATE conversations SET handoff_status='requested',handoff_reason='Staff requests takeover' WHERE id='{conv}';",user=OWNER)
 as_user(f"SELECT claim_handoff('{conv}');",user=OTHER,ok=False)
 as_user(f"SELECT claim_handoff('{conv}');",user=REP)
 assert as_user('SELECT count(*) FROM customers;',user=REP)=='1';assert as_user('SELECT count(*) FROM conversations;',user=REP)=='1'
 as_user(f"SELECT dave_qr_turn('{secret}','{uid(1001)}','SUV under $25k');",ok=False)
 resumed=json.loads(as_user('SELECT dave_qr_hiline_resume();'));assert resumed['queued'] is True;assert len(resumed['messages'])==3
 # Printed QR compatibility retains anonymous unbound access; it never grants account-linked access.
 legacy=json.loads(as_user(f"SELECT dave_qr_start('{SIGN}');",role='anon',user=''));assert as_user(f"SELECT dave_qr_verified_access('{legacy['secret']}');")=='f'
 print('PASS isolated SQL: required phone/consent; verified identity; tenant/hidden/stale vehicle denials; one lead+conversation on retries; secret rotation; grounded completed pair dedupe; owner visibility/other-tenant and shopper denial; assigned-rep claim; pause; printed QR compatibility.')
if __name__=='__main__':run()
