"""Isolated operator helper, NOT Lovable runtime code. Never run against real URLs before approval.
Reads a private manifest, fetches only a DNS-vetted pinned HTTPS endpoint and writes local sanitized
images/receipts. No credentials, Cloudways access, uploads or inventory writes. Requires Pillow.
"""
import argparse
import hashlib
import http.client
import io
import ipaddress
import json
import socket
import ssl
import time
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image
from PIL import ImageOps

HOST = "images.dealersync.com"
DEALER = "18e41ad9-fe06-407b-9533-d02c7c1830b9"
MAX_BYTES = 10 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 24_000_000

def source_parts(url):
    p = urlsplit(url)
    if len(url) > 2048 or any(c.isspace() for c in url) or p.scheme != "https" or p.hostname != HOST or p.username or p.password or p.port not in (None, 443) or p.fragment:
        raise ValueError("Source rejected")
    return p.path or "/", p.query

def public_addresses():
    addresses = sorted({entry[4][0] for entry in socket.getaddrinfo(HOST, 443, type=socket.SOCK_STREAM)})
    if not addresses or any(not ipaddress.ip_address(ip).is_global for ip in addresses):
        raise ValueError("DNS returned non-public endpoint")
    return addresses

class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self, ip):
        super().__init__(HOST, 443, timeout=20, context=ssl.create_default_context())
        self.ip = ip
    def connect(self):
        raw = socket.create_connection((self.ip, 443), self.timeout)
        try:
            if ipaddress.ip_address(raw.getpeername()[0]) != ipaddress.ip_address(self.ip):
                raise ValueError("Connected endpoint mismatch")
            self.sock = self._context.wrap_socket(raw, server_hostname=HOST)
        except Exception:
            raw.close()
            raise

def retrieve(url):
    path, query = source_parts(url)
    ip = public_addresses()[0]
    conn = PinnedHTTPS(ip)
    try:
        conn.request("GET", path + ("?" + query if query else ""), headers={"Host": HOST, "Accept": "image/jpeg,image/png,image/webp", "Accept-Encoding": "identity"})
        r = conn.getresponse()
        if r.status != 200:  # Reject ALL redirects, including same-host redirects.
            raise ValueError("Non-200 or redirect response")
        mime = r.getheader("Content-Type", "").split(";")[0].lower()
        if mime not in ("image/jpeg", "image/png", "image/webp") or r.getheader("Content-Encoding", "identity") != "identity":
            raise ValueError("Unsupported image response")
        if int(r.getheader("Content-Length", "0")) > MAX_BYTES:
            raise ValueError("Image exceeds byte limit")
        data = r.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES: raise ValueError("Image exceeds byte limit")
        return sanitize(data, mime), ip
    finally:
        conn.close()

def sanitize(data, mime):
    if not data or len(data) > MAX_BYTES: raise ValueError("Image exceeds byte limit")
    with Image.open(io.BytesIO(data)) as img:
        expected = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}[mime]
        if img.format != expected or getattr(img, "n_frames", 1) != 1: raise ValueError("Image type mismatch or animation")
        w, h = img.size
        if min(w, h) < 16 or max(w, h) > 12000 or w * h > 24_000_000: raise ValueError("Image dimension limit")
        img.load()
        oriented = ImageOps.exif_transpose(img)
        clean = Image.new("RGB", oriented.size)
        clean.paste(oriented.convert("RGB"))
        w, h = clean.size
        out = io.BytesIO(); clean.save(out, "JPEG", quality=88)
        if len(out.getvalue()) > MAX_BYTES: raise ValueError("Sanitized image exceeds byte limit")
        return out.getvalue(), w, h

def run(manifest, output, approved, limit):
    if not approved: raise ValueError("Provider rights and operator approval required")
    if manifest.get("dealershipId") != DEALER or manifest.get("providerDealerId") != "HiLineMotors" or manifest.get("host") != HOST: raise ValueError("Dealer scope rejected")
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    failures = 0
    for item in manifest["items"][:limit]:
        # Opaque UUID paths only, no VIN/stock/source names.
        import uuid
        vehicle = str(uuid.UUID(item["vehicleId"]))
        source = item["sourceUrl"]
        digest = hashlib.sha256(source.encode()).hexdigest()
        if digest != item["sourceHash"] or not 0 <= item["ordinal"] < 100: raise ValueError("Manifest integrity rejected")
        folder = output / vehicle; folder.mkdir(mode=0o700, exist_ok=True)
        target = folder / (digest + ".jpg"); receipt = folder / (digest + ".json")
        if target.exists() and receipt.exists():
            saved = json.loads(receipt.read_text())
            if hashlib.sha256(target.read_bytes()).hexdigest() == saved.get("contentHash"): continue
        try:
            for attempt in range(3):
                try:
                    (data, w, h), ip = retrieve(source)
                    break
                except Exception:
                    if attempt == 2: raise
                    time.sleep(2 ** attempt)
            tmp = target.with_suffix(".part"); tmp.write_bytes(data); tmp.replace(target)
            record = {"vehicleId": vehicle, "sourceHash": digest, "contentHash": hashlib.sha256(data).hexdigest(), "ordinal": item["ordinal"], "width": w, "height": h, "bytes": len(data), "host": HOST, "connectedIp": ip, "approvedForPublic": False}
            tmp = receipt.with_suffix(".part"); tmp.write_text(json.dumps(record)); tmp.replace(receipt)
            folder.joinpath(digest + ".failure.json").unlink(missing_ok=True)
        except Exception:
            failures += 1  # Never emit source URL, provider error or identity.
            folder.joinpath(digest + ".failure.json").write_text(json.dumps({"sourceHash": digest, "ordinal": item["ordinal"], "attempts": 3, "errorCode": "SOURCE_OR_SANITIZATION_FAILED"}))
        time.sleep(0.5)  # sequential, <=2 requests/second; rerun resumes completed receipts.
    return failures

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=Path); parser.add_argument("output", type=Path)
    parser.add_argument("--provider-rights-and-owner-approved", action="store_true")
    parser.add_argument("--limit", type=int, default=3)
    args = parser.parse_args()
    if not 1 <= args.limit <= 500000: raise SystemExit("Invalid limit")
    try:
        failures = run(json.loads(args.manifest.read_text()), args.output, args.provider_rights_and_owner_approved, args.limit)
        print("Completed local preparation; failures:", failures)
        raise SystemExit(1 if failures else 0)
    except Exception:
        raise SystemExit("Preparation blocked; review approval, manifest and isolated helper configuration")