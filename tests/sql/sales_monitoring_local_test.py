"""Disposable Unix-socket PostgreSQL ONLY; never consumes managed database credentials."""
import json,os,subprocess
from pathlib import Path
CMD=['psql','-h','/tmp/sales-monitoring-db/socket','-p','55471','-U','fixture','-d','postgres','-X','-Atq','-v','ON_ERROR_STOP=1']
def q(sql,ok=True):
 r=subprocess.run(CMD,input=sql,text=True,capture_output=True,env={'PATH':os.environ['PATH']})
 assert (r.returncode==0)==ok,r.stderr
 return r.stdout.strip()
def uid(n):return f'00000000-0000-4000-8000-{n:012d}'
ADMIN,MANAGER,REP,LATER,WRONG,UNVERIFIED=[uid(n) for n in range(1,7)]
def act(sql,user=ADMIN,aal='aal2',ok=True):return q(f"SET test.uid='{user}'; SET test.aal='{aal}'; SET ROLE authenticated; "+sql,ok)
def initialize():
 q('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS auth CASCADE; DROP SCHEMA IF EXISTS storage CASCADE;')
 q("DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE service_role BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;")
 q('''CREATE SCHEMA auth; CREATE SCHEMA storage;
 GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated,service_role;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('test.aal',true))$$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,is_anonymous boolean DEFAULT false,raw_user_meta_data jsonb DEFAULT '{}',created_at timestamptz DEFAULT now());
 CREATE TYPE public.app_role AS ENUM('platform_admin');
 CREATE TABLE public.user_roles(user_id uuid,role app_role);
 CREATE TABLE public.profiles(id uuid,full_name text,email text);
 CREATE FUNCTION public.has_role(_user_id uuid,_role app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
 CREATE TABLE storage.objects(bucket_id text,name text);
 CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$SELECT string_to_array($1,'/')$$;
 ''')
 for file in sorted(Path('drizzle/migrations').glob('*.sql')):
  n=int(file.name.split('_')[0])
  if 90<=n<=103:q(file.read_text())
 q(f"INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('{ADMIN}','owner@example.test',now()),('{MANAGER}','manager@example.test',now()),('{REP}','rep@example.test',now()),('{WRONG}','wrong@example.test',now()),('{UNVERIFIED}','unverified@example.test',NULL); INSERT INTO user_roles VALUES('{ADMIN}','platform_admin'); INSERT INTO diq_sales_staff(user_id,email,role,granted_by) VALUES('{MANAGER}','manager@example.test','manager','{ADMIN}'),('{REP}','rep@example.test','rep','{ADMIN}'),('{WRONG}','wrong@example.test','rep','{ADMIN}');")
def card(n,email,extra=''):
 return act(f"INSERT INTO diq_sales_cards(user_id,display_name,email,managed_by{',active' if extra else ''}) VALUES('{uid(n)}','Same Name','{email}','{ADMIN}'{','+extra if extra else ''}) RETURNING user_id;")
def state(n):return q(f"SELECT active::text||':'||coalesce(assigned_rep::text,'none') FROM diq_sales_cards WHERE user_id='{uid(n)}';")
def run():
 initialize()
 card(10,'rep@example.test')
 assert state(10)==f'false:{REP}', 'must reproduce original linked-card-off defect'
 prospect=act(f"INSERT INTO diq_sales_prospects(store_name,assigned_rep,created_by) VALUES('Admin Fixture','{ADMIN}','{ADMIN}') RETURNING id;")
 act(f"UPDATE diq_sales_prospects SET stage='contacted' WHERE id='{prospect}';",user=MANAGER,ok=False)
 assert act(f"SELECT count(*) FROM diq_sales_directory() WHERE user_id='{ADMIN}';",user=MANAGER)=='0'
 applied=Path('drizzle/migrations/0106_sales_card_readiness_and_assignment_safeguards.sql')
 q((applied if applied.exists() else Path('docs/remediation/12-sales-monitoring-safeguards.sql')).read_text())
 card(11,'rep@example.test');assert state(11)==f'true:{REP}'
 token=q(f"SELECT token FROM diq_sales_cards WHERE user_id='{uid(11)}';")
 assert q(f"SET ROLE anon; SELECT count(*) FROM diq_sales_public_card('{token}');")=='1'
 q(f"SET ROLE anon; SELECT diq_sales_card_lead('{token}','fixturevisitor','Fixture Buyer','Fixture Motors',NULL,'buyer@example.test','test',true);")
 assert act("SELECT count(*) FROM diq_sales_prospects WHERE email='buyer@example.test';",user=REP)=='1'
 assert act("SELECT count(*) FROM diq_sales_prospects WHERE email='buyer@example.test';",user=WRONG)=='0'
 q(f"SET ROLE anon; SELECT diq_sales_card_lead('{token}','fixturevisitor','Fixture Buyer','Fixture Motors',NULL,'buyer@example.test','test',false);",ok=False)
 card(12,'later@example.test');assert state(12)=='false:none'
 q(f"INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('{LATER}','later@example.test',now());")
 act('SELECT diq_sales_claim_preapproval();',user=WRONG)
 assert state(12)=='false:none'
 act('SELECT diq_sales_claim_preapproval();',user=LATER)
 assert state(12)==f'true:{LATER}'
 act('SELECT diq_sales_claim_preapproval();',user=LATER)
 assert q(f"SELECT count(*) FROM diq_sales_card_assignments WHERE card_user='{uid(12)}';")=='1'
 card(13,'disabled@example.test',extra='false');assert state(13)=='false:none'
 q(f"INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('{uid(30)}','disabled@example.test',now());")
 act('SELECT diq_sales_claim_preapproval();',user=uid(30));assert state(13)==f'false:{uid(30)}'
 card(14,'cancel@example.test');act(f"UPDATE diq_sales_cards SET active=false WHERE user_id='{uid(14)}';")
 q(f"INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('{uid(31)}','cancel@example.test',now());")
 act('SELECT diq_sales_claim_preapproval();',user=uid(31));assert state(14)==f'false:{uid(31)}'
 card(15,'unverified@example.test');act('SELECT diq_sales_claim_preapproval();',user=UNVERIFIED);assert state(15)=='false:none'
 card(16,'reject@example.test');act(f"UPDATE diq_sales_access_requests SET status='rejected' WHERE card_user='{uid(16)}';",ok=False)
 q(f"UPDATE diq_sales_access_requests SET status='rejected' WHERE card_user='{uid(16)}'; INSERT INTO auth.users(id,email,email_confirmed_at) VALUES('{uid(32)}','reject@example.test',now());")
 act('SELECT diq_sales_claim_preapproval();',user=uid(32));assert state(16)=='false:none'
 act(f"SELECT diq_sales_link_card('{uid(15)}','{REP}','{ADMIN}');",ok=False)
 q(f"SELECT diq_sales_link_card('{uid(15)}','{REP}','{ADMIN}');",ok=False)
 act(f"UPDATE diq_sales_cards SET awaiting_first_link=true WHERE user_id='{uid(14)}';",ok=False)
 act(f"UPDATE diq_sales_cards SET token='changed' WHERE user_id='{uid(11)}';",ok=False)
 assert state(10)==f'false:{REP}', 'legacy off card must remain off'
 assert act(f"SELECT count(*) FROM diq_sales_directory() WHERE user_id='{ADMIN}';",user=MANAGER)=='1'
 act(f"UPDATE diq_sales_prospects SET stage='contacted' WHERE id='{prospect}';",user=MANAGER)
 assert act(f"SELECT assigned_rep FROM diq_sales_prospects WHERE id='{prospect}';")==ADMIN
 assert act(f"SELECT diq_sales_role('{ADMIN}') IS NULL;",user=MANAGER)=='t'
 assert act(f"SELECT diq_sales_role('{ADMIN}') IS NULL;",aal='aal1')=='t'
 act('SELECT diq_sales_directory();',aal='aal1',ok=False)
 act(f"SELECT diq_sales_grant('rep@example.test','manager');",user=MANAGER,ok=False)
 # Manager can schedule/edit admin appointment without requiring an access grant to the admin.
 appt=act(f"INSERT INTO diq_sales_appointments(prospect_id,rep_id,kind,starts_at,created_by) VALUES('{prospect}','{ADMIN}','demo',now()+interval '1 day','{MANAGER}') RETURNING id;",user=MANAGER)
 act(f"UPDATE diq_sales_appointments SET notes='edited' WHERE id='{appt}';",user=MANAGER)
 assert q(f"SELECT rep_id FROM diq_sales_appointments WHERE id='{appt}';")==ADMIN
 act(f"UPDATE diq_sales_prospects SET assigned_rep='{REP}' WHERE id='{prospect}';",user=MANAGER)
 act(f"UPDATE diq_sales_prospects SET assigned_rep='{WRONG}' WHERE id='{prospect}';",user=REP,ok=False)
 act(f"UPDATE diq_sales_prospects SET assigned_rep=NULL WHERE id='{prospect}';",user=MANAGER)
 assert q(f"SELECT count(*) FROM diq_sales_activities WHERE prospect_id='{prospect}' AND body LIKE 'Lead assignment changed%';")=='2'
 print('PASS: original two defects reproduced; repaired card activation, public consented lead attribution, delayed/exact-email/idempotent linking, manual/legacy/rejected/unverified-off cases, identity protection, manager/admin assignments, appointment parity, audit and MFA/role denial checks.')
if __name__=='__main__':run()
