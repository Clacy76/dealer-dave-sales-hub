"""Owner-authenticated signed sanitized-byte uploader. Never retrieves source URLs.
Disabled unless --activate-after-isolated-approval; server also has an independent code lock.
Credentials come only from environment, never arguments or logs.
"""
import argparse
import hashlib
import hmac
import http.client
import io
import json
import os
import ssl
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image

ORIGINS = {'https://newlook.dealeriq.co', 'https://dealer-dave-sales-hub.lovable.app'}
MAX_BYTES = 10 * 1024 * 1024

def validate_local(data, receipt):
    if not data or len(data) > MAX_BYTES or hashlib.sha256(data).hexdigest() != receipt['contentHash']:
        raise ValueError('Local checksum/size mismatch')
    with Image.open(io.BytesIO(data)) as image:
        if image.format != 'JPEG' or image.size != (receipt['width'], receipt['height']) or image.width * image.height > 24000000:
            raise ValueError('Sanitized JPEG required')
        image.verify()

def signing_text(r):
    return '\n'.join(str(r[k]) for k in ('jobId','itemId','leaseToken','contentHash','width','height','bytes','sanitizer'))

def request(origin, path, token, payload, headers=None):
    if origin not in ORIGINS: raise ValueError('App origin rejected')
    host = urlsplit(origin).hostname
    conn = http.client.HTTPSConnection(host, timeout=30, context=ssl.create_default_context())
    try:
        conn.request('POST', path, body=payload, headers={'Authorization':'Bearer '+token, **(headers or {})})
        result = conn.getresponse()
        if result.status != 200: raise ValueError('Intake rejected; inspect private job status') # no redirects
        body = result.read(256000)
        return json.loads(body)
    finally: conn.close()

def run(origin, job_id, folder, activated, limit, interval, transport=request):
    if not activated: raise ValueError('Activation required')
    job_id = str(uuid.UUID(job_id))
    token = os.environ['DEALERIQ_OWNER_ACCESS_TOKEN']
    secret = os.environ['DEALERSYNC_PHOTO_HELPER_SECRET']
    for _ in range(limit):
        claim = transport(origin, '/api/public/photos/hiline/jobs', token, json.dumps({'action':'claim','jobId':job_id}).encode(), {'Content-Type':'application/json'})
        if claim.get('state') != 'leased': return claim.get('state')
        try:
            upload_claim(origin, claim, folder, token, secret, transport)
        except Exception:
            failure = {k: claim[k] for k in ('jobId', 'itemId', 'leaseToken')}
            failure['action'] = 'fail'
            transport(origin, '/api/public/photos/hiline/jobs', token, json.dumps(failure).encode(), {'Content-Type': 'application/json'})
        time.sleep(interval)
    return 'bounded_batch_complete'

def upload_claim(origin, claim, folder, token, secret, transport):
        vehicle = str(uuid.UUID(claim['vehicleId']))
        digest = claim['sourceHash']
        if len(digest)!=64 or any(c not in '0123456789abcdef' for c in digest): raise ValueError('Digest rejected')
        directory = folder / vehicle
        if directory.is_symlink(): raise ValueError('Symlink rejected')
        target = directory / (digest+'.jpg'); record = directory / (digest+'.json')
        if target.is_symlink() or record.is_symlink(): raise ValueError('Symlink rejected')
        if target.stat().st_size > MAX_BYTES: raise ValueError('Local byte limit')
        data = target.read_bytes(); saved = json.loads(record.read_text())
        validate_local(data, saved)
        if saved['vehicleId'] != vehicle or saved['sourceHash'] != digest or saved['host'] != 'images.dealersync.com': raise ValueError('Receipt identity rejected')
        r = {k: claim[k] for k in ('jobId','itemId','leaseToken')}
        r.update({k:saved[k] for k in ('contentHash','width','height')})
        r.update(bytes=len(data), sanitizer='pillow-rgb-jpeg-v1')
        signature = hmac.new(secret.encode(), signing_text(r).encode(), hashlib.sha256).hexdigest()
        result = transport(origin, '/api/public/photos/hiline/bytes', token, data, {'Content-Type':'image/jpeg','X-Photo-Receipt':json.dumps(r,separators=(',',':')),'X-Photo-Signature':signature})
        if result.get('state') not in ('committed_private','already_committed'): raise ValueError('Unconfirmed completion')

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('origin'); parser.add_argument('job_id'); parser.add_argument('folder',type=Path)
    parser.add_argument('--activate-after-isolated-approval',action='store_true')
    parser.add_argument('--limit',type=int,default=3); parser.add_argument('--approved-interval-seconds',type=float,required=True)
    args=parser.parse_args()
    if not 1<=args.limit<=500000 or args.approved_interval_seconds<0.5: raise SystemExit('Invalid bounded configuration')
    try: print(run(args.origin,args.job_id,args.folder,args.activate_after_isolated_approval,args.limit,args.approved_interval_seconds))
    except Exception: raise SystemExit('Upload blocked or incomplete; inspect owner job status. No credentials or private source paths logged.')
