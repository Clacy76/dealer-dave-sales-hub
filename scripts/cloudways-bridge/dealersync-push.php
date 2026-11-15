#!/usr/bin/env php
<?php
declare(strict_types=1);

/** DEPRECATED: targets the locked /api/public/feeds receiver. Use dealeriq-photo-bridge.php instead. Do not install or schedule. */
const BRIDGE_MAX_BYTES = 15728640;

function bridge_fail(string $message, int $code = 1): void {
    fwrite(STDERR, "DealerIQ bridge: {$message}\n");
    exit($code);
}

function bridge_stat(string $path): array {
    clearstatcache(true, $path);
    $stat = @lstat($path);
    if ($stat === false) bridge_fail('CSV is not available; no change was made.', 75);
    if (($stat['mode'] & 0170000) === 0120000) bridge_fail('Symbolic links are not accepted.');
    if (($stat['mode'] & 0170000) !== 0100000) bridge_fail('CSV must be a regular file.');
    return [$stat['dev'], $stat['ino'], $stat['size'], $stat['mtime']];
}

function bridge_read_stable_csv(string $path, array $expectedHeaders, int $minAgeSeconds, int $stableSeconds, int $maxBytes = BRIDGE_MAX_BYTES): array {
    if (basename($path) !== 'dealersync-dealeriq.csv') bridge_fail('Unexpected source filename.');
    if ($maxBytes < 1 || $maxBytes > BRIDGE_MAX_BYTES) bridge_fail('Invalid byte limit.');
    $before = bridge_stat($path);
    if ($before[2] < 1 || $before[2] > $maxBytes) bridge_fail('CSV is empty or exceeds 15 MiB.');
    if (time() - $before[3] < $minAgeSeconds) bridge_fail('CSV is too new; completion is not yet established.', 75);
    if ($stableSeconds > 0) sleep($stableSeconds);
    if (bridge_stat($path) !== $before) bridge_fail('CSV changed during the stability check.', 75);

    $handle = @fopen($path, 'rb'); // The only source-file open mode in this package.
    if ($handle === false) bridge_fail('CSV cannot be read; check bridge read permission.', 75);
    try {
        if (!@flock($handle, LOCK_SH | LOCK_NB)) bridge_fail('CSV is locked by another process.', 75);
        $body = '';
        while (!feof($handle)) {
            $chunk = fread($handle, 65536);
            if ($chunk === false) bridge_fail('CSV read failed.', 75);
            $body .= $chunk;
            if (strlen($body) > $maxBytes) bridge_fail('CSV exceeds 15 MiB.');
        }
        $opened = fstat($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }
    $after = bridge_stat($path);
    if ($after !== $before || [$opened['dev'], $opened['ino'], $opened['size'], $opened['mtime']] !== $before || strlen($body) !== $before[2]) {
        bridge_fail('CSV changed while being read; no delivery was attempted.', 75);
    }
    if ($body === '' || str_contains($body, "\0") || preg_match('//u', $body) !== 1) bridge_fail('CSV must be non-empty UTF-8 without NUL bytes.');
    $firstLine = strtok($body, "\r\n");
    $headers = str_getcsv($firstLine === false ? '' : $firstLine);
    if (!$headers || array_filter($headers, fn($h) => trim((string)$h) === '') || count(array_unique($headers)) !== count($headers)) bridge_fail('CSV headers are blank or duplicated.');
    if ($expectedHeaders && $headers !== $expectedHeaders) bridge_fail('CSV headers differ from the owner-approved mapping; delivery stopped.', 2);
    return ['body' => $body, 'sha256' => hash('sha256', $body), 'modified' => $before[3], 'headers' => $headers];
}

function bridge_delivery_id(string $sha256): string { return 'ds_' . substr($sha256, 0, 40); }
function bridge_signature(string $secret, string $timestamp, string $body): string { return hash_hmac('sha256', $timestamp . '.' . $body, $secret); }

function bridge_config(): array {
    $configPath = getenv('DEALERIQ_BRIDGE_CONFIG') ?: __DIR__ . '/config.php';
    if (!is_file($configPath)) bridge_fail('Private config.php is missing.');
    $config = require $configPath;
    foreach (['sourcePath','endpoint','secret','providerDealerId','expectedHeaders','stateDir'] as $key) if (!array_key_exists($key, $config)) bridge_fail("Missing config: {$key}");
    $parts = parse_url($config['endpoint']);
    if (!$parts || ($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || !preg_match('#^/api/public/feeds/[0-9a-f-]{36}$#', $parts['path'] ?? '')) bridge_fail('Endpoint must be the provisioned HTTPS source URL.');
    if (!is_string($config['secret']) || strlen($config['secret']) < 32 || str_starts_with($config['secret'], 'REPLACE_')) bridge_fail('A dedicated signing secret must be securely provisioned.');
    if ($config['providerDealerId'] !== 'HiLineMotors') bridge_fail('This package is scoped to HiLineMotors; provision a separate dealer package for another rooftop.');
    if (!is_array($config['expectedHeaders']) || !$config['expectedHeaders']) bridge_fail('Owner-approved expectedHeaders are required.');
    return $config;
}

function bridge_write_state(string $dir, array $state): void {
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) bridge_fail('Private state directory cannot be created.', 75);
    @chmod($dir, 0700);
    $tmp = $dir . '/receipt.' . getmypid() . '.tmp';
    $json = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    if (file_put_contents($tmp, $json, LOCK_EX) === false) bridge_fail('Receipt state cannot be written.', 75);
    @chmod($tmp, 0600);
    if (!rename($tmp, $dir . '/receipt.json')) bridge_fail('Receipt state cannot be finalized.', 75);
}

function bridge_post(array $config, array $file): array {
    $timestamp = (string)time();
    $headers = [
        'Content-Type: text/csv; charset=utf-8',
        'X-DealerIQ-Timestamp: ' . $timestamp,
        'X-DealerIQ-Delivery: ' . bridge_delivery_id($file['sha256']),
        'X-DealerIQ-Signature: ' . bridge_signature($config['secret'], $timestamp, $file['body']),
        'X-DealerIQ-Source-Modified: ' . $file['modified'],
        'Expect:',
    ];
    $curl = curl_init($config['endpoint']);
    if ($curl === false) bridge_fail('HTTPS client could not initialize.', 75);
    curl_setopt_array($curl, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $file['body'], CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 30,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
    ]);
    $response = curl_exec($curl);
    $error = curl_errno($curl);
    $http = (int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    if ($error) return ['http' => 0, 'status' => 'transport_error', 'retry' => true];
    $decoded = is_string($response) ? json_decode($response, true) : null;
    $status = is_array($decoded) && isset($decoded['status']) ? (string)$decoded['status'] : 'unknown';
    return ['http' => $http, 'status' => $status, 'retry' => $http === 408 || $http === 429 || $http >= 500 || $http === 0];
}

function bridge_main(): void {
    bridge_fail('Deprecated bridge. Use dealeriq-photo-bridge.php (see README.md).', 2);
    $config = bridge_config();
    if (!is_dir($config['stateDir']) && !@mkdir($config['stateDir'], 0700, true) && !is_dir($config['stateDir'])) bridge_fail('Private state directory cannot be created.', 75);
    $lock = fopen($config['stateDir'] . '/bridge.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) bridge_fail('Another bridge run is active.', 75);
    try {
        $file = bridge_read_stable_csv($config['sourcePath'], $config['expectedHeaders'], max(0, (int)$config['minAgeSeconds']), max(0, (int)$config['stableSeconds']), (int)$config['maxBytes']);
        $priorPath = $config['stateDir'] . '/receipt.json';
        $prior = is_file($priorPath) ? json_decode((string)file_get_contents($priorPath), true) : null;
        if (is_array($prior) && ($prior['sha256'] ?? '') === $file['sha256'] && in_array($prior['status'] ?? '', ['imported','duplicate','held','processing'], true)) {
            fwrite(STDOUT, "DealerIQ bridge: identical delivery already recorded ({$prior['status']}).\n");
            return;
        }
        $attempts = max(1, min(5, (int)$config['attempts']));
        for ($attempt = 1; $attempt <= $attempts; $attempt++) {
            $result = bridge_post($config, $file);
            $accepted = in_array($result['http'], [200, 202, 422], true) && in_array($result['status'], ['imported','duplicate','held','processing'], true);
            $state = ['sha256' => $file['sha256'], 'delivery' => bridge_delivery_id($file['sha256']), 'sourceModified' => gmdate('c', $file['modified']), 'status' => $result['status'], 'http' => $result['http'], 'attempt' => $attempt, 'recordedAt' => gmdate('c')];
            if ($accepted) {
                bridge_write_state($config['stateDir'], $state);
                fwrite(STDOUT, "DealerIQ bridge: receiver status {$result['status']} (HTTP {$result['http']}). No legacy files were changed.\n");
                return;
            }
            if (!$result['retry']) bridge_fail("Receiver rejected delivery with HTTP {$result['http']}; inspect owner status before changing anything.", 2);
            if ($attempt < $attempts) sleep(min(300, 10 * (2 ** ($attempt - 1))));
        }
        bridge_write_state($config['stateDir'], $state);
        bridge_fail('Receiver remains unavailable; source is unchanged and the next approved run may retry the same delivery id.', 75);
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

if (PHP_SAPI === 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) bridge_main();
