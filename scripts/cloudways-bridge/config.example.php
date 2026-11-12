<?php
// Copy to config.php in this private directory (outside public_html). Never commit the real file.
return [
    // Confirm the absolute OS path; /public_html in WinSCP is not necessarily an OS-root path.
    'sourcePath' => '/CONFIRMED_APPLICATION_PATH/public_html/data/dealersync-dealeriq.csv',
    'endpoint' => 'https://newlook.dealeriq.co/api/public/feeds/PROVISIONED_SOURCE_UUID',
    // Provision a dedicated per-source HMAC secret through the approved secure channel; never chat/email it.
    'secret' => 'REPLACE_THROUGH_SECURE_SECRET_PROVISIONING',
    'providerDealerId' => 'HiLineMotors',
    // Paste the owner-approved header names from the Integrations mapping review, in their exact order.
    'expectedHeaders' => ['DealerID', 'VIN', 'Stock', 'Year', 'Make', 'Model'],
    'stateDir' => __DIR__ . '/state',
    'minAgeSeconds' => 300,
    'stableSeconds' => 5,
    'maxBytes' => 15 * 1024 * 1024,
    'attempts' => 5,
];
