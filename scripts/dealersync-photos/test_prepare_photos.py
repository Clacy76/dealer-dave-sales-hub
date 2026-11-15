import io
import unittest
import tempfile
import hashlib
from pathlib import Path
from unittest.mock import patch
from PIL import Image
import prepare_photos as p

class PhotoSafety(unittest.TestCase):
    def test_retries_and_records_redacted_failure_then_resumes(self):
        source = "https://images.dealersync.com/private-source"
        digest = hashlib.sha256(source.encode()).hexdigest()
        manifest = {"dealershipId":p.DEALER,"providerDealerId":"HiLineMotors","host":p.HOST,"items":[{"vehicleId":"00000000-0000-4000-8000-000000000001","sourceUrl":source,"sourceHash":digest,"ordinal":0}]}
        with tempfile.TemporaryDirectory() as folder, patch.object(p,"retrieve",side_effect=ValueError("private error")) as fetch, patch.object(p.time,"sleep"):
            self.assertEqual(p.run(manifest,Path(folder),True,3),1)
            self.assertEqual(fetch.call_count,3)
            record = next(Path(folder).glob("*/*.failure.json")).read_text()
            self.assertNotIn(source,record); self.assertNotIn("private error",record)
            self.assertIn('"attempts": 3',record)
    def test_dns_private_and_mixed_blocked(self):
        for ips in [["127.0.0.1"], ["93.184.216.34", "10.0.0.1"]]:
            with patch.object(p.socket, "getaddrinfo", return_value=[(0,0,0,0,(ip,443)) for ip in ips]):
                with self.assertRaises(ValueError): p.public_addresses()
    def test_exact_host_and_https(self):
        for url in ["http://images.dealersync.com/a", "https://images.dealersync.com.evil.test/a", "https://u:p@images.dealersync.com/a", "https://127.0.0.1/a"]:
            with self.assertRaises(ValueError): p.source_parts(url)
    def test_connected_peer_mismatch(self):
        with patch.object(p.socket, "create_connection") as connect:
            connect.return_value.getpeername.return_value = ("127.0.0.1",443)
            with self.assertRaises(ValueError): p.PinnedHTTPS("93.184.216.34").connect()
            connect.return_value.close.assert_called_once()
    def test_redirect_denied_without_follow(self):
        with patch.object(p, "public_addresses", return_value=["93.184.216.34"]), patch.object(p, "PinnedHTTPS") as conn:
            conn.return_value.getresponse.return_value.status = 302
            with self.assertRaises(ValueError): p.retrieve("https://images.dealersync.com/a")
            self.assertEqual(conn.return_value.request.call_count,1)
    def test_image_decode_and_reencode(self):
        out=io.BytesIO(); Image.new("RGB",(32,32)).save(out,"PNG")
        data,w,h=p.sanitize(out.getvalue(),"image/png")
        self.assertEqual((w,h),(32,32)); self.assertEqual(Image.open(io.BytesIO(data)).format,"JPEG")
        with self.assertRaises(ValueError): p.sanitize(out.getvalue(),"image/jpeg")
    def test_byte_and_dimension_limits(self):
        with self.assertRaises(ValueError): p.sanitize(b"a"*(p.MAX_BYTES+1),"image/jpeg")
        out=io.BytesIO(); Image.new("RGB",(1,1)).save(out,"PNG")
        with self.assertRaises(ValueError): p.sanitize(out.getvalue(),"image/png")
    def test_no_download_without_approval(self):
        with patch.object(p,"retrieve") as fetch:
            with self.assertRaises(ValueError): p.run({},None,False,3)
            fetch.assert_not_called()
    def test_synthetic_batch_receipts_resume_and_scope_without_network(self):
        source = "https://images.dealersync.com/synthetic.jpg"
        digest = hashlib.sha256(source.encode()).hexdigest()
        manifest = {"dealershipId":p.DEALER,"providerDealerId":"HiLineMotors","host":p.HOST,"items":[{"vehicleId":"00000000-0000-4000-8000-000000000001","sourceUrl":source,"sourceHash":digest,"ordinal":0}]}
        out=io.BytesIO(); Image.new("RGB",(32,32)).save(out,"PNG")
        clean=p.sanitize(out.getvalue(),"image/png")
        with tempfile.TemporaryDirectory() as folder, patch.object(p,"retrieve",return_value=(clean,"93.184.216.34")) as fetch, patch.object(p.time,"sleep"):
            self.assertEqual(p.run(manifest,Path(folder),True,3),0)
            self.assertEqual(p.run(manifest,Path(folder),True,3),0)
            self.assertEqual(fetch.call_count,1)
            receipt=list(Path(folder).glob("*/*.json"))[0].read_text()
            self.assertNotIn(source,receipt)
            self.assertIn('"approvedForPublic": false',receipt)
            with self.assertRaises(ValueError): p.run({**manifest,"dealershipId":"other"},Path(folder),True,3)
            self.assertEqual(fetch.call_count,1)
if __name__ == "__main__": unittest.main()