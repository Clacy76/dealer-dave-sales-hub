"""Disposable local PostgreSQL tests ONLY. Never reads PG* credentials or shared DB.
Run after initializing /tmp/remediation-pg on port 55439 as documented in report.
Minimal fixtures validate real SQL mechanics; full application RLS/triggers still need an isolated backend.
"""
from pathlib import Path
import subprocess
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parents[2]
CMD = ['psql', '-h', '/tmp/remediation-pg', '-p', '55439', '-U', 'lovable', '-d', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1', '-At']
def sql(text):
    r = subprocess.run(CMD, input=text, text=True, capture_output=True)
    if r.returncode: raise RuntimeError(r.stderr)
    return r.stdout.strip()

sql('''CREATE SCHEMA extensions; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TABLE public.followup_touches(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dealership_id uuid,enrollment_id uuid,customer_id uuid,channel text,status text DEFAULT 'scheduled',scheduled_for timestamptz DEFAULT now(),attempts integer DEFAULT 0,last_attempt_at timestamptz,updated_at timestamptz,reason text);
CREATE TABLE public.followup_enrollments(id uuid PRIMARY KEY,dealership_id uuid,status text);
CREATE TABLE public.followup_settings(dealership_id uuid,paused boolean);
CREATE TABLE public.customers(id uuid PRIMARY KEY,dealership_id uuid,assigned_to uuid,status text,first_name text);
CREATE TABLE public.followup_consents(id uuid DEFAULT gen_random_uuid(),customer_id uuid,channel text,status text,created_at timestamptz DEFAULT now());
CREATE TABLE public.sales_tasks(id uuid DEFAULT gen_random_uuid(),dealership_id uuid,customer_id uuid,assigned_to uuid,kind text,title text,due_at timestamptz,source text,created_by uuid);
''')
sql((ROOT/'docs/remediation/01-stip-default-deny.sql').read_text())
for state,token in [('invalid','invalid'),('expired','a'*64),('revoked','b'*64),('complete','c'*64),('open','d'*64)]:
    assert sql(f"SET ROLE anon; SELECT count(*) FROM public.stip_portal_view('{token}');") == 'SET\n0', state
    print('PASS anonymous direct RPC default deny:',state)
sql((ROOT/'docs/remediation/03-followup-lease.sql').read_text())
D='00000000-0000-0000-0000-000000000001'; E='00000000-0000-0000-0000-000000000002'; C='00000000-0000-0000-0000-000000000003'; T='00000000-0000-0000-0000-000000000004'
sql(f"INSERT INTO followup_enrollments VALUES('{E}','{D}','active'); INSERT INTO customers VALUES('{C}','{D}','{D}','new','TEST Local'); INSERT INTO followup_consents(customer_id,channel,status) VALUES('{C}','phone','granted'); INSERT INTO followup_touches(id,dealership_id,enrollment_id,customer_id,channel) VALUES('{T}','{D}','{E}','{C}','phone');")
def claim(_):
    return sql(f"SELECT id||'|'||claim_token FROM followup_claim('{D}',20,300);")
with ThreadPoolExecutor(max_workers=8) as pool: results=list(pool.map(claim,range(8)))
winners=[x for x in results if x]; assert len(winners)==1, results
claim_token=winners[0].split('|')[1]
print('PASS 8 parallel PostgreSQL workers: one exclusive claimant')
assert sql(f"SELECT followup_finish('{T}',gen_random_uuid(),'held','stale');")=='f'
print('PASS stale worker rejected')
sql(f"SELECT followup_call_task('{T}','{claim_token}');")
try: sql(f"SELECT followup_call_task('{T}','{claim_token}');")
except RuntimeError: pass
else: raise AssertionError('Repeated task completion accepted')
assert sql('SELECT count(*) FROM sales_tasks;')=='1'
print('PASS task + completion atomic; repeat cannot duplicate task')
sql(f"UPDATE followup_touches SET status='scheduled',lease_expires_at=now()-interval '1 second',claim_token=gen_random_uuid() WHERE id='{T}';")
reclaimed=claim(0); assert reclaimed
assert sql(f"SELECT followup_finish('{T}','{claim_token}','held','stale');")=='f'
print('PASS expired lease reclaim fences old worker')
try: sql(f"SET ROLE anon; SELECT * FROM followup_claim('{D}',20,300);")
except RuntimeError: print('PASS anonymous dispatch denied')
else: raise AssertionError('Anonymous claim allowed')
print('All local SQL regression scenarios passed; shared backend unchanged.')