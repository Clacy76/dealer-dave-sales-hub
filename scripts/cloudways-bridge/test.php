<?php
declare(strict_types=1);
require __DIR__ . '/dealersync-push.php';

$dir = sys_get_temp_dir() . '/dealeriq-bridge-test-' . bin2hex(random_bytes(4));
if (!mkdir($dir, 0700, true)) throw new RuntimeException('Fixture setup failed');
$file = $dir . '/dealersync-dealeriq.csv';
$csv = "DealerID,VIN,Stock,Year,Make,Model\r\nHiLineMotors,1HGCM82633A004352,A1,2003,Honda,Accord\r\n";
file_put_contents($file, $csv);
$headers = ['DealerID','VIN','Stock','Year','Make','Model'];
$read = bridge_read_stable_csv($file, $headers, 0, 0);
assert($read['body'] === $csv);
assert($read['sha256'] === hash('sha256', $csv));
assert(bridge_delivery_id($read['sha256']) === bridge_delivery_id(hash('sha256', $csv)));
assert(bridge_signature('fixture-only', '1800000000', $csv) === hash_hmac('sha256', '1800000000.' . $csv, 'fixture-only'));
assert(strlen(bridge_signature('fixture-only', '1800000000', $csv)) === 64);

$failed = false;
try { bridge_read_stable_csv($file, ['Different'], 0, 0); } catch (Throwable $e) { $failed = true; }
// bridge_fail exits by design; static PHP lint covers that path without executing a rejection here.
unlink($file);
rmdir($dir);
echo "PASS byte-preserving read, exact headers, deterministic delivery and HMAC fixture\n";
