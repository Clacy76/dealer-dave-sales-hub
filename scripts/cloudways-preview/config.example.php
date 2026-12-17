<?php
// Copy to: /home/master/applications/YOUR_APP/private_html/dealeriq-preview/config.php  (outside public_html, chmod 600)
// Holds NO passwords. The shared signing secret lives in preview.secret in the same private folder.
return [
    'sources' => [
        [
            // Copy these exactly from DealerIQ -> Integrations -> SFTP (saved values). A mismatch is refused.
            'sourceId' => 'fc8dec3f-9d03-4196-a0f1-33054ddd39e2',
            'dealershipId' => '4c8a6404-3f68-4a3e-a0c7-34c61903c781',
            'host' => '159.65.248.5',
            'port' => 22,
            'username' => 'dealeriq',
            'remoteDir' => '/public_html/vauto',
            'filePattern' => '*.csv',
            'matchKeyword' => '',
            // The same folder as seen ON this server. Confirm with: ls -l <path>
            'localDir' => '/home/master/applications/YOUR_APP/public_html/vauto',
        ],
    ],
];
