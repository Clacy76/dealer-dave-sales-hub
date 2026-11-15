"""Disposable fixture only; no managed credentials or live records."""
import subprocess

CMD = ['psql', '-h', '/tmp/inactive-map-socket', '-p', '55443', '-U', 'fixture', '-d', 'postgres', '-X', '-At', '-v', 'ON_ERROR_STOP=1']
def query(sql, succeeds=True):
    r = subprocess.run(CMD, input=sql, text=True, capture_output=True)
    assert (r.returncode == 0) == succeeds, r.stderr
    return r.stdout.strip()

owner = '00000000-0000-4000-8000-000000000001'
call = "SELECT (public.save_feed_source_activation('00000000-0000-4000-8000-000000000003','DealerSync','HiLineMotors','dealersync-dealeriq.csv','csv','[\"VIN\",\"Year\",\"Make\",\"Model\",\"Photo Url List\"]','" + 'a'*64 + "','{\"vin\":\"VIN\",\"year\":\"Year\",\"make\":\"Make\",\"model\":\"Model\"}','Photo Url List',237,20,true,true,true)).active;"
query(call, False)
query("SET test.uid='00000000-0000-4000-8000-000000000099';" + call, False)
for _ in range(2):
    assert query(f"SET test.uid='{owner}'; SET ROLE authenticated;" + call).endswith('f')
assert query('SELECT count(*) FROM public.feed_source_activation;') == '1'
assert query('SELECT active FROM public.feed_source_activation;') == 'f'
assert query('SELECT status FROM public.feed_sources;') == 'draft'
assert query("SELECT mapping FROM public.feed_sources;") == '{}'
assert query("SELECT has_table_privilege('authenticated','public.feed_source_activation','UPDATE');") == 'f'
assert query("SELECT has_function_privilege('anon','public.save_feed_source_activation(uuid,text,text,text,text,jsonb,text,jsonb,text,integer,numeric,boolean,boolean,boolean)','EXECUTE');") == 'f'
query("UPDATE public.feed_sources SET status='active';")
query(f"SET test.uid='{owner}';" + call, False)
query("UPDATE public.feed_sources SET status='draft';")
print('PASS owner save/re-save stays inactive; anonymous/non-owner/active-source denied; no source mapping/status mutation; direct UPDATE denied')