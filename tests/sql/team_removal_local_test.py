"""Disposable Unix-socket PostgreSQL only; no managed credentials or live rows."""
import json, os, subprocess
from pathlib import Path
CMD=['psql','-h','/tmp/team-removal-db/socket','-p','55479','-U','fixture','-d','postgres','-X','-Atq','-v','ON_ERROR_STOP=1']
def q(sql,ok=True):
 r=subprocess.run(CMD,input=sql,text=True,capture_output=True,env={'PATH':os.environ['PATH']})
 assert (r.returncode==0)==ok,r.stderr
 return r.stdout.strip()
def uid(n): return f'00000000-0000-4000-8000-{n:012d}'
d,other,owner,manager,rep,staff=[uid(n) for n in range(1,7)]
def act(user,sql,ok=True):return q(f"SET test.uid='{user}'; SET ROLE authenticated; "+sql,ok)
q('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS auth CASCADE;')
q('''DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$; CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TYPE public.dealership_role AS ENUM ('owner','general_manager','general_sales_manager','sales_manager','finance_manager','consultant','inventory_staff');
CREATE TABLE dealerships(id uuid PRIMARY KEY,deleted_at timestamptz);
CREATE TABLE profiles(id uuid PRIMARY KEY,email text);
CREATE TABLE memberships(id uuid PRIMARY KEY,dealership_id uuid,user_id uuid,role dealership_role,active boolean);
CREATE TABLE customers(id uuid PRIMARY KEY,dealership_id uuid,assigned_to uuid,created_by uuid,history text);
CREATE TABLE conversations(id uuid PRIMARY KEY,dealership_id uuid,customer_id uuid,assigned_to uuid,handoff_status text,handoff_claimed_by uuid,history text, handoff_requested_at timestamptz, handoff_sla_due_at timestamptz, handoff_claimed_at timestamptz, handoff_ack_at timestamptz, handler text, handoff_reason text);
CREATE TABLE conversation_messages(dealership_id uuid,conversation_id uuid,kind text,body text,author_id uuid);
CREATE TABLE sales_tasks(id uuid PRIMARY KEY,dealership_id uuid,assigned_to uuid,status text);
CREATE TABLE appointments(id uuid PRIMARY KEY,dealership_id uuid,assigned_to uuid,status text);
CREATE TABLE business_cards(id uuid PRIMARY KEY,dealership_id uuid,user_id uuid,active boolean);
CREATE TABLE invitations(id uuid PRIMARY KEY,dealership_id uuid,email text,accepted_at timestamptz,expires_at timestamptz);
CREATE TABLE audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
CREATE FUNCTION dealership_role_group(text) RETURNS dealership_role[] LANGUAGE sql IMMUTABLE AS $$SELECT CASE WHEN $1='owner' THEN ARRAY['owner','general_manager','general_sales_manager']::dealership_role[] ELSE ARRAY['owner','general_manager','general_sales_manager','sales_manager','finance_manager']::dealership_role[] END$$;
CREATE FUNCTION dealership_is_active(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM dealerships WHERE id=$1 AND deleted_at IS NULL)$$;
CREATE FUNCTION is_dealer_manager(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=$1 AND dealership_id=$2 AND active AND role=ANY(dealership_role_group('manager')))$$;
CREATE FUNCTION is_member(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=$1 AND dealership_id=$2 AND active)$$;
GRANT SELECT ON customers,conversations TO authenticated;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY cust_sel ON customers FOR SELECT TO authenticated USING (is_dealer_manager(auth.uid(),dealership_id) OR (is_member(auth.uid(),dealership_id) AND (assigned_to=auth.uid() OR created_by=auth.uid())));
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY conv_sel ON conversations FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM customers WHERE customers.id=conversations.customer_id));
''')
q(f"INSERT INTO dealerships VALUES('{d}',NULL),('{other}',NULL); INSERT INTO profiles VALUES('{rep}','rep@example.test');")
for n,dealer,user,role in [(11,d,owner,'owner'),(12,d,manager,'sales_manager'),(13,d,rep,'consultant'),(14,d,rep,'inventory_staff'),(15,other,rep,'consultant'),(16,d,staff,'consultant')]:
 q(f"INSERT INTO memberships VALUES('{uid(n)}','{dealer}','{user}','{role}',true)")
for dealer,n in [(d,21),(other,22)]:
 q(f"INSERT INTO customers VALUES('{uid(n)}','{dealer}','{rep}','{rep}','keep client history'); INSERT INTO conversations(id,dealership_id,assigned_to,handoff_status,handoff_claimed_by,history) VALUES('{uid(n)}','{dealer}','{rep}','claimed','{rep}','keep transcript'); INSERT INTO sales_tasks VALUES('{uid(n)}','{dealer}','{rep}','open'); INSERT INTO appointments VALUES('{uid(n)}','{dealer}','{rep}','scheduled'); INSERT INTO business_cards VALUES('{uid(n)}','{dealer}','{rep}',true); INSERT INTO invitations VALUES('{uid(n)}','{dealer}','rep@example.test',NULL,now()+interval '14 days');")
# Use the real current handoff/assignment/audit trigger functions captured in the fixture.
q(f"INSERT INTO conversations(id,dealership_id,assigned_to,handoff_status,handoff_claimed_by,history) VALUES('{uid(23)}','{d}','{staff}','claimed','{rep}','other staff assignment'),('{uid(24)}','{d}','{rep}','claimed','{staff}','other staff claim');")
q(f"UPDATE conversations SET customer_id=CASE WHEN dealership_id='{d}' THEN '{uid(21)}'::uuid ELSE '{uid(22)}'::uuid END")
q(Path('tests/sql/team-removal-triggers.fixture.sql').read_text())
q(Path('drizzle/migrations/0124_preserve_other_staff_conversation_claims_on_removal.sql').read_text())
call=f"SELECT remove_team_profile('{d}','{rep}');"
q(call,False);act(staff,call,False);act(uid(99),call,False)
act(manager,f"SELECT remove_team_profile('{d}','{manager}');",False)
act(manager,f"SELECT remove_team_profile('{d}','{owner}');",False)
act(manager,f"SELECT remove_team_profile('{other}','{rep}');",False)
q(f"UPDATE memberships SET active=false WHERE user_id='{manager}';")
act(manager,call,False)
q(f"UPDATE memberships SET active=true WHERE user_id='{manager}'; UPDATE dealerships SET deleted_at=now() WHERE id='{d}';")
act(manager,call,False)
q(f"UPDATE dealerships SET deleted_at=NULL WHERE id='{d}';")
result=json.loads(act(manager,call))
assert result['clients']==1 and result['conversations']==3 and result['memberships']==2 and result['cards']==1 and result['invitations']==1
assert result['tasksRetained']==1 and result['appointmentsRetained']==1
assert q(f"SELECT count(*) FROM memberships WHERE dealership_id='{d}' AND user_id='{rep}' AND NOT active AND removed_at IS NOT NULL")=='2'
assert q(f"SELECT history FROM customers WHERE id='{uid(21)}' AND assigned_to IS NULL")=='keep client history'
assert q(f"SELECT history FROM conversations WHERE id='{uid(21)}' AND assigned_to IS NULL AND handoff_status='requested' AND handoff_claimed_by IS NULL")=='keep transcript'
assert q('SELECT count(*) FROM profiles')=='1'
assert q('SELECT count(*) FROM customers')=='2' and q('SELECT count(*) FROM conversations')=='4'
assert q(f"SELECT assigned_to FROM conversations WHERE id='{uid(23)}'")==staff
assert q(f"SELECT handoff_claimed_by FROM conversations WHERE id='{uid(24)}' AND assigned_to IS NULL")==staff
assert q(f"SELECT assigned_to FROM customers WHERE id='{uid(22)}'")==rep
assert q(f"SELECT active FROM memberships WHERE dealership_id='{other}' AND user_id='{rep}'")=='t'
assert q(f"SELECT active FROM business_cards WHERE dealership_id='{other}'")=='t'
assert q(f"SELECT count(*) FROM invitations WHERE dealership_id='{other}' AND expires_at>now()")=='1'
assert act(manager,f"SELECT count(*) FROM customers WHERE dealership_id='{d}'")=='1'
assert act(rep,f"SELECT count(*) FROM customers WHERE dealership_id='{d}'")=='0'
assert act(rep,f"SELECT count(*) FROM customers WHERE dealership_id='{other}'")=='1'
assert act(manager,f"SELECT count(*) FROM conversations WHERE dealership_id='{d}'")=='3'
assert act(rep,f"SELECT count(*) FROM conversations WHERE dealership_id='{d}'")=='0'
assert q('SELECT count(*) FROM sales_tasks')=='2' and q('SELECT count(*) FROM appointments')=='2'
assert q("SELECT count(*) FROM audit_events WHERE action='team.profile_removed'")=='1'
assert json.loads(act(manager,call))['alreadyRemoved'] is True
assert q("SELECT count(*) FROM audit_events WHERE action='team.profile_removed'")=='1'
assert q("SELECT has_function_privilege('anon','public.remove_team_profile(uuid,uuid)','EXECUTE')")=='f'
q(f"UPDATE memberships SET active=true WHERE id='{uid(13)}'")
assert q(f"SELECT removed_at IS NULL FROM memberships WHERE id='{uid(13)}'")=='t'
# Ownership hidden in a secondary/inactive role still protects the entire profile.
q(f"INSERT INTO memberships(id,dealership_id,user_id,role,active) VALUES('{uid(71)}','{d}','{uid(70)}','general_sales_manager',false),('{uid(72)}','{d}','{uid(70)}','consultant',true)")
act(owner,f"SELECT remove_team_profile('{d}','{uid(70)}');",False)
# An audit failure must roll back client reassignment and membership removal together.
q(f"INSERT INTO customers VALUES('{uid(80)}','{d}','{staff}','{staff}','rollback proof'); ALTER TABLE audit_events ADD CONSTRAINT reject_removal CHECK(action<>'team.profile_removed') NOT VALID;")
act(manager,f"SELECT remove_team_profile('{d}','{staff}');",False)
assert q(f"SELECT assigned_to FROM customers WHERE id='{uid(80)}'")==staff
assert q(f"SELECT active AND removed_at IS NULL FROM memberships WHERE user_id='{staff}'")=='t'
q('ALTER TABLE audit_events DROP CONSTRAINT reject_removal;')
print('PASS: unassigned clients/transcripts retained; all dealer roles removed; live claims reopened; other dealer/global identity untouched; cards/invites stopped; work retained; self/owner/staff/inactive/cross-dealer/anonymous denied; retry/audit/restore marker verified.')
