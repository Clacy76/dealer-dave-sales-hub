#!/usr/bin/env php
<?php
declare(strict_types=1);
/**
 * DealerIQ Cloudways-local photo bridge (HiLine / DealerSync).
 * Reads the delivered CSV read-only on this server, downloads only images.dealersync.com photos the owner
 * approved, re-encodes them (metadata removed) and sends them over HTTPS with an Ed25519 signature.
 * No SFTP, no shared password, no legacy file is written or moved.
 *
 *   php dealeriq-photo-bridge.php keygen   # once: creates private key, prints PUBLIC key for the owner panel
 *   php dealeriq-photo-bridge.php ping     # proves DealerIQ accepts this key
 *   php dealeriq-photo-bridge.php source   # sends the current CSV for VIN/stock proof (no inventory changes)
 *   php dealeriq-photo-bridge.php photos   # processes owner-approved photo items
 */
const DIQ_PROTOCOL = 'DIQ-BRIDGE-1';
const DIQ_SANITIZER = 'php-gd-rgb-jpeg-v1';
const DIQ_PHOTO_HOST = 'images.dealersync.com';
const DIQ_MAX_SOURCE_IMAGE = 15728640;
const DIQ_MAX_UPLOAD = 10485760;
const DIQ_MAX_EDGE = 2400;

function diq_fail(string $m, int $code = 1): never { fwrite(STDERR, "DealerIQ bridge: {$m}\n"); exit($code); }
function diq_say(string $m): void { echo "DealerIQ bridge: {$m}\n"; }

function diq_config(): array {
    $path = getenv('DEALERIQ_BRIDGE_CONFIG') ?: __DIR__ . '/config.php';
    if (!is_file($path)) diq_fail('config.php is missing; copy config.example.php to config.php.');
    $c = require $path;
    foreach (['sourcePath','baseUrl','keyFile','stateDir'] as $k) if (empty($c[$k])) diq_fail("Missing config: {$k}");
    $u = parse_url($c['baseUrl']);
    $local = getenv('DEALERIQ_BRIDGE_ALLOW_LOCAL_TEST') === '1' && ($u['host'] ?? '') === 'localhost';
    if (!$u || (($u['scheme'] ?? '') !== 'https' && !$local) || isset($u['user']) || isset($u['query']) || (isset($u['path']) && $u['path'] !== '/')) diq_fail('baseUrl must be a plain https origin.');
    if (str_contains($c['sourcePath'], 'CONFIRM')) diq_fail('Set the confirmed absolute sourcePath first.');
    return $c + ['expectedHeaderCount' => 29, 'minAgeSeconds' => 300, 'stableSeconds' => 5, 'maxBytes' => 15728640, 'photoLimitPerRun' => 3, 'runSeconds' => 240];
}

function diq_require_ext(): void {
    foreach (['sodium','curl','gd'] as $e) if (!extension_loaded($e)) diq_fail("PHP extension '{$e}' is required.");
}

// ---------- keys ----------
function diq_keygen(array $c): void {
    $file = $c['keyFile'];
    if (file_exists($file)) diq_fail('A key already exists; delete it deliberately (then revoke the old key in DealerIQ) to rotate.');
    $dir = dirname($file);
    umask(077);
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) diq_fail('Cannot create private key folder.');
    chmod($dir, 0700);
    $pair = sodium_crypto_sign_keypair();
    $secret = sodium_crypto_sign_secretkey($pair);
    $public = sodium_crypto_sign_publickey($pair);
    if (file_put_contents($file, base64_encode($secret), LOCK_EX) === false) diq_fail('Cannot write key file.');
    chmod($file, 0600);
    sodium_memzero($secret); sodium_memzero($pair);
    diq_say('Private key saved (0600). Paste this PUBLIC key into DealerIQ → HiLine → Integrations → Cloudways photo bridge:');
    echo base64_encode($public) . "\n";
}

function diq_secret_key(array $c): string {
    $file = $c['keyFile'];
    if (!is_file($file)) diq_fail('No private key; run keygen first.');
    if ((fileperms($file) & 0077) !== 0) diq_fail('Key file must be 0600 (chmod 600).');
    $sk = base64_decode(trim((string)file_get_contents($file)), true);
    if ($sk === false || strlen($sk) !== SODIUM_CRYPTO_SIGN_SECRETKEYBYTES) diq_fail('Key file is invalid.');
    return $sk;
}

function diq_key_id(string $sk): string { return substr(hash('sha256', sodium_crypto_sign_publickey_from_secretkey($sk)), 0, 16); }

function diq_canonical(string $path, int $ts, string $nonce, string $body, string $extra): string {
    return implode("\n", [DIQ_PROTOCOL, 'POST', $path, (string)$ts, $nonce, hash('sha256', $body), $extra]);
}

/** Signed POST. Returns [httpCode, decodedJson|null]. */
function diq_post(array $c, string $op, string $body, string $contentType, array $extraHeaders = [], string $extra = ''): array {
    $sk = diq_secret_key($c);
    $path = '/api/public/photos/hiline/bridge/' . $op;
    $ts = time();
    $nonce = bin2hex(random_bytes(16));
    $sig = base64_encode(sodium_crypto_sign_detached(diq_canonical($path, $ts, $nonce, $body, $extra), $sk));
    $headers = array_merge([
        'Content-Type: ' . $contentType,
        'X-DealerIQ-Key: ' . diq_key_id($sk),
        'X-DealerIQ-Timestamp: ' . $ts,
        'X-DealerIQ-Nonce: ' . $nonce,
        'X-DealerIQ-Signature: ' . $sig,
        'Expect:',
    ], $extraHeaders);
    sodium_memzero($sk);
    $local = getenv('DEALERIQ_BRIDGE_ALLOW_LOCAL_TEST') === '1';
    $ch = curl_init(rtrim($c['baseUrl'], '/') . $path);
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 60, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_PROTOCOLS => $local ? (CURLPROTO_HTTPS | CURLPROTO_HTTP) : CURLPROTO_HTTPS,
    ]);
    $resp = curl_exec($ch);
    $err = curl_errno($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if ($err) return [0, null];
    $json = is_string($resp) ? json_decode($resp, true) : null;
    return [$code, is_array($json) ? $json : null];
}

// ---------- CSV (read-only) ----------
function diq_stat(string $p): array {
    clearstatcache(true, $p);
    $s = @lstat($p);
    if ($s === false) diq_fail('CSV not found at sourcePath.', 75);
    if (($s['mode'] & 0170000) !== 0100000) diq_fail('CSV must be a regular file (no symlinks).');
    return [$s['dev'], $s['ino'], $s['size'], $s['mtime']];
}

function diq_read_csv(array $c): array {
    $p = $c['sourcePath'];
    if (basename($p) !== 'dealersync-dealeriq.csv') diq_fail('Unexpected source filename.');
    $before = diq_stat($p);
    if ($before[2] < 1 || $before[2] > (int)$c['maxBytes']) diq_fail('CSV empty or too large.');
    if (time() - $before[3] < (int)$c['minAgeSeconds']) diq_fail('CSV is still being delivered; try again later.', 75);
    if ((int)$c['stableSeconds'] > 0) sleep((int)$c['stableSeconds']);
    if (diq_stat($p) !== $before) diq_fail('CSV changed during stability check.', 75);
    $body = @file_get_contents($p, false, null, 0, (int)$c['maxBytes'] + 1); // read-only
    if ($body === false) diq_fail('CSV not readable by this user.', 75);
    if (diq_stat($p) !== $before || strlen($body) !== $before[2]) diq_fail('CSV changed while reading.', 75);
    if (str_contains($body, "\0") || preg_match('//u', $body) !== 1) diq_fail('CSV must be UTF-8 text.');
    return ['body' => $body, 'modified' => $before[3]];
}

function diq_parse_rows(string $body): array {
    $fh = fopen('php://memory', 'w+b'); fwrite($fh, $body); rewind($fh);
    $rows = [];
    while (($r = fgetcsv($fh, 0, ',', '"', '')) !== false) { if ($r === [null]) continue; $rows[] = $r; }
    fclose($fh);
    return $rows;
}

/** Mirrors DealerIQ diagnosePhotoCell: split between URLs on | ; , or newlines, trim, dedupe in order. */
function diq_photo_tokens(string $cell): array {
    $v = trim($cell);
    if ($v === '') return [];
    if ($v[0] === '[') { $j = json_decode($v, true); $t = is_array($j) ? array_map(fn($x) => trim((string)$x), $j) : [$v]; }
    else $t = array_map('trim', preg_split('~(?:[|;,\r\n]+)\s*(?=(?:https?://|//))~i', $v) ?: []);
    return array_values(array_unique(array_filter($t, fn($x) => $x !== '')));
}

function diq_find_photo_url(array $rows, string $vin, string $stock, int $ordinal, string $sourceHash): ?string {
    $h = $rows[0] ?? [];
    $vi = array_search('VIN', $h, true); $si = array_search('Stock #', $h, true); $pi = array_search('Photo Url List', $h, true);
    if ($vi === false || $si === false || $pi === false) return null;
    foreach (array_slice($rows, 1) as $r) {
        if (strtoupper(trim((string)($r[$vi] ?? ''))) !== strtoupper($vin) || strtoupper(trim((string)($r[$si] ?? ''))) !== strtoupper((string)$stock)) continue;
        $url = diq_photo_tokens((string)($r[$pi] ?? ''))[$ordinal] ?? null;
        return ($url !== null && hash_equals($sourceHash, hash('sha256', $url))) ? $url : null;
    }
    return null;
}

// ---------- photo download + sanitize ----------
function diq_download(string $url): ?string {
    $u = parse_url($url);
    if (!$u || ($u['scheme'] ?? '') !== 'https' || strtolower($u['host'] ?? '') !== DIQ_PHOTO_HOST || isset($u['user']) || isset($u['port'])) return null;
    $buf = '';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 30, CURLOPT_USERAGENT => 'DealerIQ-HiLine-PhotoBridge/1',
        CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$buf) { $buf .= $chunk; return strlen($buf) > DIQ_MAX_SOURCE_IMAGE ? 0 : strlen($chunk); },
    ]);
    $ok = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return ($ok && $code === 200 && $buf !== '') ? $buf : null;
}

/** Removes every APPn (except APP0/JFIF) and COM segment before scan data. */
function diq_strip_jpeg_metadata(string $jpg): string {
    if (substr($jpg, 0, 2) !== "\xFF\xD8") throw new RuntimeException('not jpeg');
    $out = "\xFF\xD8"; $i = 2; $n = strlen($jpg);
    while ($i + 4 <= $n) {
        if ($jpg[$i] !== "\xFF") throw new RuntimeException('bad segment');
        $marker = ord($jpg[$i + 1]);
        if ($marker === 0xDA) { $out .= substr($jpg, $i); return $out; }
        $len = (ord($jpg[$i + 2]) << 8) | ord($jpg[$i + 3]);
        $seg = substr($jpg, $i, $len + 2);
        if (!(($marker >= 0xE1 && $marker <= 0xEF) || $marker === 0xFE)) $out .= $seg;
        $i += $len + 2;
    }
    throw new RuntimeException('no scan');
}

function diq_sanitize(string $raw): ?array {
    $info = @getimagesizefromstring($raw);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) return null;
    [$w, $h] = $info;
    if ($w < 16 || $h < 16 || $w > 12000 || $h > 12000 || $w * $h > 24000000) return null;
    $src = @imagecreatefromstring($raw);
    if (!$src) return null;
    $scale = min(1.0, DIQ_MAX_EDGE / max($w, $h));
    $nw = max(16, (int)round($w * $scale)); $nh = max(16, (int)round($h * $scale));
    $dst = imagecreatetruecolor($nw, $nh);
    imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
    imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imageinterlace($dst, false);
    ob_start(); imagejpeg($dst, null, 86); $jpg = (string)ob_get_clean();
    imagedestroy($src); imagedestroy($dst);
    try { $jpg = diq_strip_jpeg_metadata($jpg); } catch (Throwable) { return null; }
    if ($jpg === '' || strlen($jpg) > DIQ_MAX_UPLOAD) return null;
    return ['bytes' => $jpg, 'width' => $nw, 'height' => $nh];
}

// ---------- commands ----------
function diq_lock(array $c) {
    if (!is_dir($c['stateDir']) && !mkdir($c['stateDir'], 0700, true)) diq_fail('Cannot create state folder.', 75);
    $l = fopen($c['stateDir'] . '/bridge.lock', 'c');
    if ($l === false || !flock($l, LOCK_EX | LOCK_NB)) diq_fail('Another bridge run is active.', 75);
    return $l;
}

function diq_cmd_ping(array $c): void {
    [$code, $json] = diq_post($c, 'ping', '{}', 'application/json');
    if ($code !== 200) diq_fail("DealerIQ did not accept this key (HTTP {$code}" . (isset($json['error']) ? ": {$json['error']}" : '') . '). Register the public key in the owner panel.', 2);
    diq_say('Key accepted for HiLineMotors. Three-car test ' . (!empty($json['canary']) ? 'enabled' : 'locked') . '; bulk import ' . (!empty($json['bulk']) ? 'enabled' : 'locked') . '.');
}

function diq_cmd_source(array $c): void {
    $lock = diq_lock($c);
    $csv = diq_read_csv($c);
    $rows = diq_parse_rows($csv['body']);
    if (count($rows[0] ?? []) !== (int)$c['expectedHeaderCount']) diq_fail('CSV header count differs from the owner-approved mapping; nothing sent.', 2);
    $modified = gmdate('Y-m-d\TH:i:s\Z', $csv['modified']);
    [$code, $json] = diq_post($c, 'source', $csv['body'], 'text/csv; charset=utf-8', ['X-Source-Modified-At: ' . $modified], $modified);
    if ($code !== 200 || ($json['state'] ?? '') !== 'photo_source_held') diq_fail("Source not accepted (HTTP {$code}" . (isset($json['error']) ? ": {$json['error']}" : '') . ').', 2);
    diq_say(sprintf('CSV held privately: %d rows, %d matched by VIN+stock, %d unmatched, %d saved cars absent, %d photo links. No inventory changed.', $json['rows'], $json['matched'], $json['unmatched'], $json['absent'], $json['urlCount']));
    flock($lock, LOCK_UN);
}

function diq_daily_result_state(array $s, string $state, string $centralDay, int $now): array {
    if (in_array($state, ['synced', 'already_synced', 'disabled'], true)) {
        $s['day'] = $centralDay;
        // Manual `daily` must arm the same photo worker as a cron-started daily run.
        $s['workUntil'] = $state === 'disabled' ? 0 : $now + 20 * 3600;
    } else $s['retryAt'] = $now + 900;
    return $s;
}

function diq_photo_poll_due(array $s, int $now): bool {
    // Active work continues each minute. An idle bridge discovers newly approved batches every five minutes.
    return $now < ($s['workUntil'] ?? 0) || $now >= ($s['nextQueueCheck'] ?? 0);
}

/** Daily receiver is separate from source: source always remains photo-only. */
function diq_cmd_daily(array $c): array {
    $lock = diq_lock($c);
    $csv = diq_read_csv($c);
    $modified = gmdate('Y-m-d\TH:i:s\Z', $csv['modified']);
    [$code, $json] = diq_post($c, 'daily', $csv['body'], 'text/csv; charset=utf-8', ['X-Source-Modified-At: ' . $modified], $modified);
    flock($lock, LOCK_UN);
    if ($code !== 200) diq_fail("Daily sync rejected (HTTP {$code}); check DealerIQ daily status.", 2);
    if (!is_dir($c['stateDir'])) mkdir($c['stateDir'], 0700, true);
    $file = $c['stateDir'] . '/daily.json';
    $s = is_file($file) ? (json_decode((string)file_get_contents($file), true) ?: []) : [];
    $now = time();
    $s = diq_daily_result_state($s, (string)($json['state'] ?? ''), (new DateTimeImmutable('now'))->setTimezone(new DateTimeZone('America/Chicago'))->format('Y-m-d'), $now);
    file_put_contents($file, json_encode($s), LOCK_EX); chmod($file, 0600);
    diq_say('Daily sync: ' . ($json['state'] ?? 'unknown') . '; new photo items ' . ($json['queued'] ?? 0));
    return $json ?? [];
}

function diq_daily_due(DateTimeImmutable $now, ?string $completedDay): bool {
    $local = $now->setTimezone(new DateTimeZone('America/Chicago'));
    // Spring-forward has no 02:35: run at the first available minute after it (03:00).
    return $local->format('H:i') >= '02:35' && $local->format('H:i') < '06:00' && $completedDay !== $local->format('Y-m-d');
}

/** Local ticks are idle; a signed queue discovery runs every five minutes when no work is active. */
function diq_cmd_tick(array $c): void {
    if (!is_dir($c['stateDir'])) mkdir($c['stateDir'], 0700, true);
    $tick = fopen($c['stateDir'] . '/tick.lock', 'c');
    if (!$tick || !flock($tick, LOCK_EX | LOCK_NB)) return;
    $file = $c['stateDir'] . '/daily.json';
    $s = is_file($file) ? (json_decode((string)file_get_contents($file), true) ?: []) : [];
    $now = new DateTimeImmutable('now');
    if (diq_daily_due($now, $s['day'] ?? null) && time() >= ($s['retryAt'] ?? 0)) {
        $s['retryAt'] = time() + 900;
        file_put_contents($file, json_encode($s), LOCK_EX); chmod($file, 0600);
        diq_cmd_daily($c);
        $s = is_file($file) ? (json_decode((string)file_get_contents($file), true) ?: []) : [];
    }
    if (diq_photo_poll_due($s, time())) {
        $s['nextQueueCheck'] = time() + 300;
        $s['workUntil'] = time() + 20 * 3600;
        file_put_contents($file, json_encode($s), LOCK_EX); chmod($file, 0600);
        diq_cmd_photos($c);
        if (is_file($c['stateDir'] . '/photos-idle')) $s['workUntil'] = 0;
        file_put_contents($file, json_encode($s), LOCK_EX); chmod($file, 0600);
    }
    flock($tick, LOCK_UN);
}

function diq_cmd_photos(array $c): void {
    $lock = diq_lock($c);
    if (is_file($c['stateDir'] . '/photos-idle')) unlink($c['stateDir'] . '/photos-idle');
    $csv = diq_read_csv($c);
    $rows = diq_parse_rows($csv['body']);
    $done = 0; $failed = 0;
    $deadline = time() + max(30, min(1500, (int)($c['runSeconds'] ?? 240)));
    for ($n = 0; $n < max(1, min(1000, (int)$c['photoLimitPerRun'])) && time() < $deadline; $n++) {
        [$code, $lease] = diq_post($c, 'claim', '{}', 'application/json');
        if ($code !== 200 || !is_array($lease)) { diq_say("Claim failed (HTTP {$code}); will try next run."); break; }
        if (($lease['state'] ?? '') !== 'leased') {
            diq_say('No approved photo waiting (' . ($lease['state'] ?? 'unknown') . ').');
            if (($lease['state'] ?? '') === 'idle') touch($c['stateDir'] . '/photos-idle');
            break;
        }
        if (is_file($c['stateDir'] . '/photos-idle')) unlink($c['stateDir'] . '/photos-idle');
        $fail = function (string $why) use ($c, $lease, &$failed) {
            $failed++;
            diq_post($c, 'fail', json_encode(['itemId' => $lease['itemId'], 'leaseToken' => $lease['leaseToken'], 'code' => $why]), 'application/json');
            diq_say("Stock {$lease['stock']} photo {$lease['ordinal']}: {$why}; retry scheduled.");
        };
        $url = diq_find_photo_url($rows, (string)$lease['vin'], (string)$lease['stock'], (int)$lease['ordinal'], (string)$lease['sourceHash']);
        if ($url === null) { $fail('SOURCE_URL_NOT_IN_CURRENT_CSV'); continue; }
        $raw = diq_download($url);
        if ($raw === null) { $fail('DOWNLOAD_FAILED'); continue; }
        $img = diq_sanitize($raw);
        if ($img === null) { $fail('IMAGE_REJECTED'); continue; }
        $receipt = json_encode(['jobId' => $lease['jobId'], 'itemId' => $lease['itemId'], 'leaseToken' => $lease['leaseToken'], 'contentHash' => hash('sha256', $img['bytes']), 'width' => $img['width'], 'height' => $img['height'], 'bytes' => strlen($img['bytes']), 'sanitizer' => DIQ_SANITIZER], JSON_UNESCAPED_SLASHES);
        [$code, $res] = diq_post($c, 'bytes', $img['bytes'], 'image/jpeg', ['X-Photo-Receipt: ' . $receipt], $receipt);
        if ($code === 200 && in_array($res['state'] ?? '', ['committed_private', 'already_committed'], true)) { $done++; diq_say("Stock {$lease['stock']} photo " . ((int)$lease['ordinal'] + 1) . " stored privately ({$img['width']}x{$img['height']})."); }
        else diq_say("Stock {$lease['stock']}: upload not confirmed (HTTP {$code}); DealerIQ recorded a retry.");
    }
    diq_say("Run finished: {$done} stored, {$failed} failed. Owner reviews photos in DealerIQ before display.");
    flock($lock, LOCK_UN);
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    diq_require_ext();
    $c = diq_config();
    // Some hosts set register_argc_argv=Off, leaving $argv empty; fall back to $_SERVER and an env override.
    $diqArgs = $GLOBALS['argv'] ?? $_SERVER['argv'] ?? [];
    $diqCmd = strtolower(trim((string)($diqArgs[1] ?? getenv('DEALERIQ_BRIDGE_CMD') ?: '')));
    if ($diqCmd === '' && !ini_get('register_argc_argv')) diq_fail("This server's PHP has register_argc_argv=Off, so the command word was not received. Run: php -d register_argc_argv=1 dealeriq-photo-bridge.php keygen   (or: DEALERIQ_BRIDGE_CMD=keygen php dealeriq-photo-bridge.php)");
    match ($diqCmd) {
        'keygen' => diq_keygen($c),
        'ping' => diq_cmd_ping($c),
        'source' => diq_cmd_source($c),
        'daily' => diq_cmd_daily($c),
        'tick' => diq_cmd_tick($c),
        'photos' => diq_cmd_photos($c),
        default => diq_fail('Usage: php dealeriq-photo-bridge.php keygen|ping|source|photos|daily|tick (received: "' . $diqCmd . '")'),
    };
}
