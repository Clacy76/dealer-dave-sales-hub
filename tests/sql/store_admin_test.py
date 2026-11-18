"""Disposable local fixture only. Run against /tmp/store-admin-socket, never managed credentials."""
import subprocess
from pathlib import Path

CMD = ['psql', '-h', '/tmp/store-admin-socket', '-p', '55444', '-U', 'fixture', '-d', 'postgres', '-X', '-At', '-v', 'ON_ERROR_STOP=1']
def query(sql, succeeds=True):
    r = subprocess.run(CMD, input=sql, text=True, capture_output=True)
    assert (r.returncode == 0) == succeeds, r.stderr
    return r.stdout.strip()

def uid(n): return f'00000000-0000-4000-8000-{n:012d}'
d, other = uid(100), uid(200)
owner, admin, staff, platform = uid(1), uid(2), uid(3), uid(4)
query("""
CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
CREATE TYPE public.dealership_role AS ENUM ('owner','sales_manager','consultant','inventory_staff');
CREATE TABLE public.dealerships(id uuid primary key,deleted_at timestamptz);
CREATE TABLE public.memberships(id uuid primary key,dealership_id uuid,user_id uuid,role public.dealership_role,active boolean);
CREATE TABLE public.audit_events(dealership_id uuid,actor_id uuid,action text,entity text,entity_id uuid,details jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE FUNCTION public.dealership_is_active(d uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.dealerships WHERE id=d AND deleted_at IS NULL) $$;
CREATE FUNCTION public.has_dealership_role(u uuid,d uuid,r public.dealership_role[]) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.memberships m JOIN public.dealerships de ON de.id=m.dealership_id WHERE m.user_id=u AND m.dealership_id=d AND m.active AND m.role=ANY(r) AND de.deleted_at IS NULL) $$;
"""
      + f"INSERT INTO public.dealerships VALUES('{d}',NULL),('{other}',NULL);"
      + f"INSERT INTO public.memberships VALUES('{uid(11)}','{d}','{owner}','owner',true),('{uid(12)}','{d}','{admin}','sales_manager',true),('{uid(13)}','{d}','{staff}','consultant',true),('{uid(14)}','{other}','{uid(5)}','consultant',true);")
query(Path('drizzle/migrations/0081_store_admin_team_management.sql').read_text())
def change(actor, mid, role, active=True, succeeds=True):
    return query(f"SET test.uid='{actor}'; SET ROLE authenticated; SELECT public.update_team_member('{mid}','{role}',{'true' if active else 'false'});", succeeds)

change(admin, uid(13), 'inventory_staff')
assert query(f"SELECT role FROM memberships WHERE id='{uid(13)}'") == 'inventory_staff'
change(admin, uid(13), 'sales_manager', False)
assert query(f"SELECT active FROM memberships WHERE id='{uid(13)}'") == 'f'
change(admin, uid(13), 'consultant', True)
change(admin, uid(12), 'owner', succeeds=False)
change(admin, uid(13), 'owner', succeeds=False)
change(admin, uid(11), 'consultant', succeeds=False)
change(admin, uid(14), 'sales_manager', succeeds=False)
change(platform, uid(13), 'sales_manager', succeeds=False)
change(staff, uid(12), 'consultant', succeeds=False)
change(owner, uid(11), 'consultant', succeeds=False)
change(owner, uid(13), 'owner')
change(owner, uid(13), 'consultant')
# Protect all membership rows of an owner, not just their owner row.
query(f"INSERT INTO memberships VALUES('{uid(15)}','{d}','{owner}','consultant',true)")
change(admin, uid(15), 'sales_manager', succeeds=False)
query(f"UPDATE memberships SET active=false WHERE id='{uid(12)}'")
change(admin, uid(13), 'consultant', succeeds=False)
query(f"UPDATE memberships SET active=true WHERE id='{uid(12)}'; UPDATE dealerships SET deleted_at=now() WHERE id='{d}'")
change(admin, uid(13), 'consultant', succeeds=False)
assert query('SELECT count(*) FROM audit_events') == '5'
assert query("SELECT has_function_privilege('anon','public.update_team_member(uuid,public.dealership_role,boolean)','EXECUTE')") == 'f'
print('PASS actual migration: admin edit/deactivate/restore, owner authority, self/owner/cross-tenant/platform/consultant/inactive/deleted denials, protected owner secondary row, five audited successes, anon execution denied')