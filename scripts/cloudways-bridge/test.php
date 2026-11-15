<?php
declare(strict_types=1);
// Offline tests for dealeriq-photo-bridge.php. No network, no real feed. Run: php -d zend.assertions=1 -d assert.exception=1 test.php
require __DIR__ . '/dealeriq-photo-bridge.php';

assert(!diq_daily_due(new DateTimeImmutable('2026-11-16T08:34:00Z'), null), 'winter before 02:35 not due');
assert(diq_daily_due(new DateTimeImmutable('2026-11-16T08:35:00Z'), null), 'winter 02:35 CST due');
assert(diq_daily_due(new DateTimeImmutable('2026-07-16T07:35:00Z'), null), 'summer 02:35 CDT due');
assert(!diq_daily_due(new DateTimeImmutable('2026-07-16T07:35:00Z'), '2026-07-16'), 'once per Central day');
assert(diq_daily_due(new DateTimeImmutable('2027-03-14T08:00:00Z'), null), 'missing spring 02:35 runs at 03:00');
$armed = diq_daily_result_state([], 'synced', '2026-11-15', 1000);
assert($armed['day'] === '2026-11-15' && $armed['workUntil'] === 73000, 'manual daily arms photo work');
$armedAgain = diq_daily_result_state([], 'already_synced', '2026-11-15', 1000);
assert($armedAgain['workUntil'] === 73000, 'idempotent daily also arms photo work');
assert(diq_daily_result_state([], 'disabled', '2026-11-15', 1000)['workUntil'] === 0, 'disabled daily does not process daily photos');
$waiting = diq_daily_result_state([], 'waiting_for_delivery', '2026-11-15', 1000);
assert(!isset($waiting['day']) && $waiting['retryAt'] === 1900, 'stale delivery waits without marking success');
assert(diq_photo_poll_due(['workUntil' => 1001, 'nextQueueCheck' => 5000], 1000), 'active work continues each minute');
assert(diq_photo_poll_due(['workUntil' => 0, 'nextQueueCheck' => 1000], 1000), 'idle worker discovers owner-approved batches');
assert(!diq_photo_poll_due(['workUntil' => 0, 'nextQueueCheck' => 1001], 1000), 'idle local tick makes no HTTP request');

$dir = sys_get_temp_dir() . '/diq-bridge-test-' . bin2hex(random_bytes(4));
mkdir($dir, 0700, true);
$c = ['keyFile' => "$dir/private/bridge.key", 'stateDir' => "$dir/state"];
ob_start(); diq_keygen($c); $out = ob_get_clean();
preg_match('~^([A-Za-z0-9+/]{43}=)$~m', $out, $m);
assert(isset($m[1]), 'public key printed');
assert((fileperms($c['keyFile']) & 0777) === 0600, 'key 0600');
assert((fileperms(dirname($c['keyFile'])) & 0777) === 0700, 'dir 0700');
$sk = diq_secret_key($c);
$pk = base64_decode($m[1]);
assert(sodium_crypto_sign_publickey_from_secretkey($sk) === $pk);
$msg = diq_canonical('/api/public/photos/hiline/bridge/ping', 1800000000, 'abcdefabcdefabcdef', '{}', '');
assert(sodium_crypto_sign_verify_detached(sodium_crypto_sign_detached($msg, $sk), $msg, $pk));
assert(diq_key_id($sk) === substr(hash('sha256', $pk), 0, 16));

$cell = 'https://images.dealersync.com/a/1.jpg|https://images.dealersync.com/a/2.jpg| https://images.dealersync.com/a/1.jpg';
assert(diq_photo_tokens($cell) === ['https://images.dealersync.com/a/1.jpg', 'https://images.dealersync.com/a/2.jpg']);
$rows = [['DealerId','VIN','Stock #','Photo Url List'], ['HiLineMotors','1HGCM82633A004352','A1',$cell]];
assert(diq_find_photo_url($rows, '1HGCM82633A004352', 'a1', 1, hash('sha256', 'https://images.dealersync.com/a/2.jpg')) === 'https://images.dealersync.com/a/2.jpg');
assert(diq_find_photo_url($rows, '1HGCM82633A004352', 'A1', 1, str_repeat('0', 64)) === null, 'hash mismatch rejected');
assert(diq_find_photo_url($rows, '1HGCM82633A004352', 'B9', 0, hash('sha256', 'https://images.dealersync.com/a/1.jpg')) === null, 'stock must match');
assert(diq_download('https://evil.example.com/x.jpg') === null && diq_download('http://images.dealersync.com/x.jpg') === null, 'host/scheme pinned');

$im = imagecreatetruecolor(3000, 2000); imagefill($im, 0, 0, imagecolorallocate($im, 30, 90, 160));
ob_start(); imagejpeg($im, null, 90); $raw = ob_get_clean();
$raw = "\xFF\xD8\xFF\xE1\x00\x08Exif\x00\x00" . substr($raw, 2); // inject EXIF
$s = diq_sanitize($raw);
assert($s !== null && $s['width'] === 2400 && $s['height'] === 1600, 'downscaled');
assert(!str_contains($s['bytes'], 'Exif') && !str_contains($s['bytes'], 'CREATOR'), 'metadata stripped');
file_put_contents("$dir/out.jpg", $s['bytes']);
fwrite(STDOUT, json_encode(['publicKey' => $m[1], 'message' => $msg, 'signature' => base64_encode(sodium_crypto_sign_detached($msg, $sk)), 'jpeg' => "$dir/out.jpg"]) . "\n");
echo "PASS keygen perms, Ed25519 signing, token mirror, VIN+stock+hash lookup, host pinning, sanitize+strip\n";
