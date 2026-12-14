"""Actual proposed SQL, Unix-socket disposable database only. No live credentials."""
import subprocess, concurrent.futures
from pathlib import Path
CMD=['psql','-h','/tmp/team-role-db/socket','-p','55481','-U','fixture','-d','postgres','-X','-Atq','-v','ON_ERROR_STOP=1']
def q(sql,ok=True):
 r=subprocess.run(CMD,input=sql,text=True,capture_output=True)
 assert (r.returncode==0)==ok,r.stderr
 return r.stdout.strip()
def uid(n): return f'00000000-0000-4000-8000-{n:012d}'
d,other,owner,manager,rep,staff=[uid(n) for n in range(1,7)]
def change(actor,mid,role,active=True,dealer=d,ok=True):
 return q(f"SET test.uid='{actor}'; SET ROLE authenticated; SELECT update_dealership_team_member('{dealer}','{mid}','{role}',{'true' if active else 'false'});",ok)
q('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS auth CASCADE;')
q('''DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$; CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth,public TO authenticated,anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TYPE dealership_role AS ENUM ('owner','general_manager','general_sales_manager','sales_manager','finance_manager','consultant','inventory_staff');
CREATE TABLE dealerships(id uuid PRIMARY KEY,deleted_at timestamptz);
CREATE TABLE memberships(id uuid PRIMARY KEY,dealership_id uuid,user_id uuid,role dealership_role,active boolean,removed_at timestamptz,location_id uuid,UNIQUE(dealership_id,user_id,role));
CREATE TABLE audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
CREATE TABLE profiles(id uuid PRIMARY KEY,full_name text);
CREATE TABLE business_cards(id uuid PRIMARY KEY,user_id uuid,dealership_id uuid,token text,active boolean);
CREATE TABLE customers(id uuid PRIMARY KEY,user_id uuid,dealership_id uuid,history text);
CREATE FUNCTION dealership_is_active(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM dealerships WHERE id=$1 AND deleted_at IS NULL)$$;
CREATE FUNCTION has_dealership_role(uuid,uuid,dealership_role[]) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM memberships JOIN dealerships d ON d.id=dealership_id WHERE user_id=$1 AND dealership_id=$2 AND active AND role=ANY($3) AND d.deleted_at IS NULL)$$;
''')
# Exact capability helpers from the existing migration, excluding old role update.
old=Path('drizzle/migrations/0119_dealership_role_capability_groups.sql').read_text()
q(old[old.index('create or replace function public.dealership_role_group'):old.index('-- Team access changes:')].replace(', service_role',''))
marker=Path('drizzle/migrations/0123_team_profile_removal_with_client_retention.sql').read_text()
q(marker[marker.index('CREATE OR REPLACE FUNCTION public.team_membership_restore_marker'):marker.index('CREATE OR REPLACE FUNCTION public.remove_team_profile')])
q(Path('drizzle/migrations/0127_reconcile_team_role_concurrent_onboarding.sql').read_text())
q(f"INSERT INTO dealerships VALUES('{d}',NULL),('{other}',NULL);")
def member(n,user,role,active=True,dealer=d,removed='NULL',location='NULL'):
 q(f"INSERT INTO memberships VALUES('{uid(n)}','{dealer}','{user}','{role}',{'true' if active else 'false'},{removed},{location});")
member(11,owner,'owner');member(12,manager,'sales_manager');member(13,rep,'consultant',location=f"'{uid(501)}'");member(14,rep,'inventory_staff');member(15,rep,'consultant',dealer=other);member(16,staff,'consultant')
q(f"INSERT INTO profiles VALUES('{rep}','Keep profile'); INSERT INTO business_cards VALUES('{uid(50)}','{rep}','{d}','permanent-link',false); INSERT INTO customers VALUES('{uid(60)}','{rep}','{d}','Keep history');")
change(manager,uid(13),'sales_manager')
assert q(f"SELECT role||'|'||active||'|'||location_id FROM memberships WHERE id='{uid(13)}'")==f'sales_manager|true|{uid(501)}'
change(manager,uid(13),'sales_manager')
assert q('SELECT count(*) FROM audit_events')=='1'
print('PASS ordinary promotion preserves source id/location; retry does not add audit.')
# Actual Gary-shaped collision: removed target and active selected consultant.
member(21,uid(20),'consultant',location=f"'{uid(502)}'");member(22,uid(20),'sales_manager',False,removed='now()',location=f"'{uid(503)}'");member(23,uid(20),'inventory_staff')
change(manager,uid(21),'sales_manager')
assert q(f"SELECT active AND removed_at IS NULL FROM memberships WHERE id='{uid(22)}'")=='t'
assert q(f"SELECT NOT active AND removed_at IS NOT NULL AND role='consultant' FROM memberships WHERE id='{uid(21)}'")=='t'
assert q(f"SELECT location_id FROM memberships WHERE id='{uid(22)}'")==uid(503)
assert q(f"SELECT active FROM memberships WHERE id='{uid(23)}'")=='t'
audit=q('SELECT count(*) FROM audit_events');change(manager,uid(21),'sales_manager');assert q('SELECT count(*) FROM audit_events')==audit
print('PASS removed-target collision restores target, retires only selected source, preserves both ids/locations and unrelated role; retry idempotent.')
# Concurrent equal requests serialize to one transition/audit.
member(31,uid(30),'consultant');member(32,uid(30),'sales_manager',False,removed='now()')
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
 list(pool.map(lambda _:change(manager,uid(31),'sales_manager'),range(2)))
assert q(f"SELECT count(*) FROM audit_events WHERE entity_id='{uid(31)}'")=='1'
# Two separate source roles merge into one active existing target, no duplicates.
member(41,uid(40),'consultant');member(42,uid(40),'inventory_staff');member(43,uid(40),'sales_manager')
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
 list(pool.map(lambda mid:change(manager,uid(mid),'sales_manager'),[41,42]))
assert q(f"SELECT count(*) FROM memberships WHERE user_id='{uid(40)}' AND active")=='1'
print('PASS concurrent retries and two-source reconciliation preserve unique target.')
# Race with a separate onboarding upsert, which does not take the dealer lock.
member(101,uid(100),'consultant')
q(f"CREATE FUNCTION delay_role() RETURNS trigger LANGUAGE plpgsql AS $$$$ BEGIN IF OLD.id='{uid(101)}' AND NEW.role<>OLD.role THEN PERFORM pg_advisory_xact_lock(61001); END IF; RETURN NEW; END $$$$; CREATE TRIGGER delay_role BEFORE UPDATE ON memberships FOR EACH ROW EXECUTE FUNCTION delay_role();".replace('$$$$','$$'))
# Hold the trigger at an advisory lock until the concurrent target is committed.
holder=subprocess.Popen(CMD,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
holder.stdin.write('SELECT pg_advisory_lock(61001);\n');holder.stdin.flush()
# Confirm the holder lock before submitting the edit, without timed sleeps.
while q("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND objid=61001 AND granted")!='1': pass
with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
 pending=pool.submit(lambda:change(manager,uid(101),'sales_manager'))
 while q("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND objid=61001 AND NOT granted")!='1': pass
 member(102,uid(100),'sales_manager')
 holder.stdin.write('SELECT pg_advisory_unlock(61001);\n');holder.stdin.close();holder.wait(timeout=5)
 pending.result(timeout=5)
q('DROP TRIGGER delay_role ON memberships; DROP FUNCTION delay_role();')
assert q(f"SELECT count(*) FROM memberships WHERE user_id='{uid(100)}' AND active AND role='sales_manager'")=='1'
assert q(f"SELECT NOT active AND removed_at IS NOT NULL FROM memberships WHERE id='{uid(101)}'")=='t'
print('PASS concurrent onboarding target insert is reconciled without dropping unique constraint.')
# Failure must roll back both rows.
member(71,uid(70),'consultant');member(72,uid(70),'sales_manager',False,removed='now()')
q("ALTER TABLE audit_events ADD CONSTRAINT reject_role CHECK(action<>'membership.updated') NOT VALID;")
change(manager,uid(71),'sales_manager',ok=False)
assert q(f"SELECT active FROM memberships WHERE id='{uid(71)}'")=='t'
assert q(f"SELECT active FROM memberships WHERE id='{uid(72)}'")=='f'
q('ALTER TABLE audit_events DROP CONSTRAINT reject_role;')
print('PASS audit failure rolls back complete reconciliation.')
# Existing and explicit-dealer permissions, including dual-dealer owner.
change(manager,uid(11),'consultant',ok=False);change(manager,uid(16),'owner',ok=False);change(owner,uid(11),'consultant',ok=False)
change(staff,uid(12),'consultant',ok=False);change(uid(999),uid(16),'sales_manager',ok=False)
change(owner,uid(15),'sales_manager',dealer=d,ok=False)
change(manager,uid(15),'sales_manager',dealer=other,ok=False)
member(17,owner,'owner',dealer=other)
change(owner,uid(15),'sales_manager',dealer=d,ok=False)
member(81,uid(80),'owner',False);member(82,uid(80),'consultant')
change(manager,uid(82),'sales_manager',ok=False)
q(f"UPDATE memberships SET active=false WHERE id='{uid(12)}'");change(manager,uid(16),'sales_manager',ok=False)
q(f"UPDATE memberships SET active=true WHERE id='{uid(12)}'; UPDATE dealerships SET deleted_at=now() WHERE id='{d}'");change(manager,uid(16),'sales_manager',ok=False)
q(f"UPDATE dealerships SET deleted_at=NULL WHERE id='{d}'")
q(f"SELECT update_team_member('{uid(16)}','sales_manager',true)",False)
assert q("SELECT has_function_privilege('anon','public.update_dealership_team_member(uuid,uuid,public.dealership_role,boolean)','EXECUTE')")=='f'
assert q("SELECT has_function_privilege('anon','public.update_team_member(uuid,public.dealership_role,boolean)','EXECUTE')")=='f'
# Last-owner protection when two concurrent owners attempt each other's demotion.
member(91,uid(90),'owner');member(92,uid(93),'owner')
q(f"UPDATE memberships SET active=false WHERE id='{uid(11)}'")
def demote(pair):
 actor,mid=pair
 r=subprocess.run(CMD,input=f"SET test.uid='{uid(actor)}'; SET ROLE authenticated; SELECT update_team_member('{uid(mid)}','consultant',true);",text=True,capture_output=True)
 return r.returncode
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool: results=list(pool.map(demote,[(90,92),(93,91)]))
assert sum(r==0 for r in results)==1,results
assert q(f"SELECT count(*) FROM memberships WHERE dealership_id='{d}' AND role='owner' AND active")=='1'
assert q("SELECT full_name FROM profiles")=='Keep profile'
assert q("SELECT token||'|'||active FROM business_cards")=='permanent-link|false'
assert q("SELECT history FROM customers")=='Keep history'
assert q(f"SELECT role||'|'||active FROM memberships WHERE id='{uid(15)}'")=='consultant|true'
assert q(f"SELECT active FROM memberships WHERE id='{uid(14)}'")=='t'
print('PASS self/owner/hidden-owner/inactive/deleted/anonymous/cross-tenant denials, concurrent last-owner preservation; unrelated roles, other dealer, profile/card/history unchanged.')
