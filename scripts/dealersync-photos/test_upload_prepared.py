import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import upload_prepared as uploader

class UploadFailures(unittest.TestCase):
    def test_missing_local_file_returns_claim_to_durable_retry(self):
        calls=[]
        def transport(origin,path,token,payload,headers):
            import json
            body=json.loads(payload); calls.append(body)
            if body['action']=='fail': return {'state':'retry_recorded'}
            return {'state':'leased','jobId':'00000000-0000-4000-8000-000000000001','itemId':'00000000-0000-4000-8000-000000000002','leaseToken':'00000000-0000-4000-8000-000000000003','vehicleId':'00000000-0000-4000-8000-000000000004','sourceHash':'a'*64}
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ,{'DEALERIQ_OWNER_ACCESS_TOKEN':'synthetic-token','DEALERSYNC_PHOTO_HELPER_SECRET':'synthetic-secret'}), patch.object(uploader.time,'sleep'):
            result=uploader.run('https://newlook.dealeriq.co','00000000-0000-4000-8000-000000000001',Path(folder),True,1,0.5,transport)
        self.assertEqual(result,'bounded_batch_complete')
        self.assertEqual([c['action'] for c in calls],['claim','fail'])

if __name__=='__main__': unittest.main()