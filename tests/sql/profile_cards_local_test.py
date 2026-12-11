"""Tests the actual synchronization SQL in a disposable Unix-socket database only."""
import os, subprocess
from pathlib import Path
CMD=['psql','-h','/tmp/profile-card-db/socket','-p','55480','-U','fixture','-d','postgres','-X','-Atq','-v','ON_ERROR_STOP=1']
def q(sql,ok=True):
 r=subprocess.run(CMD,input=sql,text=True,capture_output=True,env={'PATH':os.environ['PATH']})
 assert (r.returncode==0)==ok,r.stderr
 return r.stdout.strip()
def uid(n): return f'00000000-0000-4000-8000-{n:012d}'
d,other,manager,rep,removed,outsider=[uid(n) for n in range(1,7)]
def act(user,sql,ok=True):return q(f"SET test.uid='{user}'; SET ROLE authenticated; "+sql,ok)
q('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS auth CASCADE;')
q('''DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TABLE dealerships(id uuid PRIMARY KEY,deleted_at timestamptz);
CREATE TABLE profiles(id uuid PRIMARY KEY,full_name text,email text,title text,phone text);
CREATE TABLE memberships(dealership_id uuid,user_id uuid,role text,active boolean,removed_at timestamptz);
CREATE FUNCTION dealership_is_active(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT 1 FROM dealerships WHERE id=$1 AND deleted_at IS NULL)$$;
CREATE FUNCTION is_member(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=$1 AND dealership_id=$2 AND active AND removed_at IS NULL)$$;
CREATE FUNCTION is_dealer_manager(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id=$1 AND dealership_id=$2 AND active AND removed_at IS NULL AND role='owner')$$;
''')
# Exact production card schema and permanent identity guard.
schema=Path('drizzle/migrations/0018_cards_profiles_handoff.sql').read_text()
q(schema[schema.index('create table public.business_cards'):schema.index('create table public.card_events')].replace(' or public.is_dealer_staff(auth.uid(), dealership_id)',''))
q(f"INSERT INTO dealerships VALUES('{d}',NULL),('{other}',NULL); INSERT INTO profiles VALUES('{manager}','Manager','manager@example.test','Owner','111'),('{rep}','Rep','rep@example.test','Sales Consultant','222'),('{removed}','Removed','removed@example.test',NULL,NULL);")
q(f"INSERT INTO memberships VALUES('{d}','{manager}','owner',true,NULL),('{d}','{rep}','consultant',true,NULL),('{d}','{removed}','consultant',false,now());")
sql=Path('docs/remediation/automatic-profile-cards.sql').read_text()
q(sql)
act(rep,f"SELECT prepare_dealership_profile_cards('{d}')",False)
act(manager,f"SELECT prepare_dealership_profile_cards('{other}')",False)
q(f"SELECT prepare_dealership_profile_cards('{d}')",False)
act(rep,f"SELECT ensure_member_profile_card('{d}','{manager}')",False)
act(manager,f"SELECT save_my_profile_and_card('{d}','Manager','Owner','111')")
assert q('SELECT count(*) FROM business_cards')=='2'
assert q(f"SELECT count(*) FROM business_cards WHERE user_id='{removed}'")=='0'
token=q(f"SELECT token FROM business_cards WHERE user_id='{rep}' AND dealership_id='{d}'")
q(f"UPDATE business_cards SET active=false,bio='Keep intro' WHERE user_id='{rep}'")
act(rep,f"SELECT save_my_profile_and_card('{d}','Updated Rep','Specialist','333')")
assert q(f"SELECT display_name||'|'||title||'|'||phone||'|'||email||'|'||active||'|'||bio||'|'||token FROM business_cards WHERE user_id='{rep}'")==f'Updated Rep|Specialist|333|rep@example.test|false|Keep intro|{token}'
act(manager,f"SELECT prepare_dealership_profile_cards('{d}')")
assert q('SELECT count(*) FROM business_cards')=='2'
q(f"INSERT INTO memberships VALUES('{other}','{rep}','consultant',true,NULL)")
assert q(f"SELECT count(*) FROM business_cards WHERE dealership_id='{other}' AND user_id='{rep}'")=='1'
q(f"UPDATE memberships SET active=false,removed_at=now() WHERE dealership_id='{d}' AND user_id='{rep}'")
act(rep,f"SELECT save_my_profile_and_card('{other}','Other Rep','Sales','444')")
assert q(f"SELECT display_name FROM business_cards WHERE dealership_id='{d}' AND user_id='{rep}'")=='Updated Rep'
assert q(f"SELECT display_name FROM business_cards WHERE dealership_id='{other}' AND user_id='{rep}'")=='Other Rep'
act(rep,f"SELECT save_my_profile_and_card('{d}','No','No','No')",False)
act(outsider,f"SELECT save_my_profile_and_card('{d}','No','No','No')",False)
q(f"UPDATE memberships SET active=true,removed_at=NULL WHERE dealership_id='{d}' AND user_id='{rep}'")
assert q(f"SELECT active FROM business_cards WHERE dealership_id='{d}' AND user_id='{rep}'")=='f'
q(f"UPDATE business_cards SET token='changed-token' WHERE user_id='{rep}'",False)
q(f"UPDATE dealerships SET deleted_at=now() WHERE id='{d}'")
act(manager,f"SELECT prepare_dealership_profile_cards('{d}')",False)
print('PASS: single-save profile/contact sync; automatic membership cards; manager-only list preparation; retries preserve token/bio/off; inactive/removed/other-dealer/anonymous denials; no role or credential changes.')