<?php
// DealerIQ Cloudways photo bridge — copy to config.php in the SAME private folder (outside public_html).
// Contains NO passwords or secrets. The private signing key is generated on this server by `keygen`.
return [
    // Absolute OS path of the DealerSync delivery. Confirm with: ls -l <path>
    'sourcePath' => '/home/master/applications/cudggbtdfk/public_html/data/dealersync-dealeriq.csv',
    // DealerIQ address that serves the bridge endpoints (stable preview address until publishing is approved).
    'baseUrl' => 'https://project--5255f90f-be74-43ae-a104-bcbbed2984a9-dev.lovable.app',
    // Ed25519 private key file, created by `keygen` with 0600 permissions. Never copy it anywhere.
    'keyFile' => __DIR__ . '/private/bridge.key',
    'stateDir' => __DIR__ . '/state',
    'expectedHeaderCount' => 29,
    'minAgeSeconds' => 300,
    'stableSeconds' => 5,
    'maxBytes' => 15 * 1024 * 1024,
    // Photos processed per `photos` run. Only the owner-approved three-car test is served right now.
    'photoLimitPerRun' => 3,
];
