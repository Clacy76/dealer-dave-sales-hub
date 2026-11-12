import io
import unittest
from unittest.mock import patch
from PIL import Image
import prepare_photos as p

class PhotoSafety(unittest.TestCase):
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
if __name__ == "__main__": unittest.main()