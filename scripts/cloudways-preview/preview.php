<?php
// DealerIQ read-only file preview for Cloudways. Upload to: public_html/dealeriq/preview.php
// Reads the newest matching inventory file from an approved LOCAL folder on this server and returns it,
// signed, to DealerIQ's "Test connection & fetch". No SFTP login, no password, no writes, no imports.
declare(strict_types=1);
error_reporting(0); ini_set('display_errors', '0');

const DIQ_MAX_BYTES = 15728640; // 15 MB, same limit as the app
const DIQ_KNOWN = [
    'approved' => 'SFTP source or server host key has not been approved',
    'policy' => 'Saved SFTP settings do not match the approved source policy',
    'none' => 'No matching inventory file was found in the saved folder',
    'size' => 'Inventory preview file must be between 1 byte and 15 MB',
    'changing' => 'Inventory file is still changing; try again after the upload finishes',
    'changed' => 'Inventory file changed during the download; try again',
];

final class DiqRefused extends RuntimeException {}

function diq_config(): array {
    $path = getenv('DIQ_PREVIEW_CONFIG') ?: dirname(__DIR__, 2) . '/private_html/dealeriq-preview/config.php';
    $c = is_file($path) ? require $path : null;
    if (!is_array($c) || !is_array($c['sources'] ?? null)) throw new RuntimeException('config');
    $secretFile = (string)($c['secretFile'] ?? dirname($path) . '/preview.secret');
    $secret = is_file($secretFile) ? trim((string)file_get_contents($secretFile)) : '';
    if (strlen($secret) < 32) throw new RuntimeException('secret');
    $c['secret'] = $secret;
    $c['stateDir'] = (string)($c['stateDir'] ?? dirname($path) . '/state');
    return $c;
}

function diq_glob(string $glob): string {
    $out = '';
    foreach (str_split($glob === '' ? '*' : $glob) as $ch) $out .= $ch === '*' ? '.*' : ($ch === '?' ? '.' : preg_quote($ch, '/'));
    return '/^' . $out . '$/i';
}

/** Exact source + dealership pair; the request can never widen the approved folder or filename rule. */
function diq_policy(array $request, array $sources): array {
    foreach ($sources as $p) {
        if (($p['sourceId'] ?? null) !== ($request['sourceId'] ?? '') || ($p['dealershipId'] ?? null) !== ($request['dealershipId'] ?? '')) continue;
        foreach (['host', 'port', 'username', 'remoteDir', 'filePattern', 'matchKeyword'] as $k) {
            if (!array_key_exists($k, $request) || $request[$k] !== ($p[$k] ?? null)) throw new DiqRefused(DIQ_KNOWN['policy']);
        }
        if (!is_string($p['localDir'] ?? null) || $p['localDir'] === '') break;
        return $p;
    }
    throw new DiqRefused(DIQ_KNOWN['approved']);
}

/** Newest regular file in the approved folder that matches the saved pattern and keyword. */
function diq_pick(array $p): array {
    $dir = realpath($p['localDir']);
    if ($dir === false || !is_dir($dir)) throw new DiqRefused(DIQ_KNOWN['none']);
    $re = diq_glob((string)$p['filePattern']); $kw = strtolower(trim((string)$p['matchKeyword']));
    $best = null; $seen = 0;
    foreach (scandir($dir) ?: [] as $name) {
        if (++$seen > 10000) throw new RuntimeException('too many entries');
        if ($name === '.' || $name === '..' || strlen($name) > 255 || preg_match('/[\\\\\/\x00-\x1f]/', $name)) continue;
        $full = $dir . '/' . $name;
        if (is_link($full) || !is_file($full) || realpath($full) !== $full) continue; // stays inside the folder
        if (!preg_match($re, $name) || ($kw !== '' && !str_contains(strtolower($name), $kw))) continue;
        $m = filemtime($full);
        if ($best === null || $m > $best['mtime']) $best = ['name' => $name, 'path' => $full, 'mtime' => $m, 'size' => filesize($full)];
    }
    if ($best === null) throw new DiqRefused(DIQ_KNOWN['none']);
    if (!is_int($best['size']) || $best['size'] <= 0 || $best['size'] > DIQ_MAX_BYTES) throw new DiqRefused(DIQ_KNOWN['size']);
    return $best;
}

function diq_read(array $file, int $pauseMicros): string {
    usleep($pauseMicros); clearstatcache();
    if (filesize($file['path']) !== $file['size'] || filemtime($file['path']) !== $file['mtime']) throw new DiqRefused(DIQ_KNOWN['changing']);
    $h = fopen($file['path'], 'rb'); // read-only
    if ($h === false) throw new RuntimeException('open');
    $text = stream_get_contents($h, DIQ_MAX_BYTES + 1); fclose($h); clearstatcache();
    if ($text === false || strlen($text) !== $file['size'] || filesize($file['path']) !== $file['size'] || filemtime($file['path']) !== $file['mtime']) throw new DiqRefused(DIQ_KNOWN['changed']);
    if (!mb_check_encoding($text, 'UTF-8')) throw new RuntimeException('encoding');
    return $text;
}

/** One use per request id: a replayed signed request is refused. */
function diq_once(string $stateDir, string $nonce): bool {
    if (!is_dir($stateDir) && !mkdir($stateDir, 0700, true)) return false;
    foreach (glob($stateDir . '/n-*') ?: [] as $old) if (filemtime($old) < time() - 300) @unlink($old);
    $h = @fopen($stateDir . '/n-' . $nonce, 'x');
    if ($h === false) return false;
    fclose($h); return true;
}

function diq_reply(int $status, string $body, array $headers = []): never {
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
    foreach ($headers as $k => $v) header($k . ': ' . $v);
    echo $body; exit;
}

if (PHP_SAPI === 'cli') {
    // php preview.php check  -> shows which file each approved source would return. Prints no file contents.
    try { $c = diq_config(); } catch (Throwable) { fwrite(STDERR, "Config or secret file missing/invalid. See README.\n"); exit(1); }
    echo "Secret file: present\n";
    foreach ($c['sources'] as $p) {
        try { $f = diq_pick($p); echo "{$p['sourceId']}: {$f['name']} | {$f['size']} bytes | changed " . gmdate('Y-m-d H:i:s', $f['mtime']) . " UTC\n"; }
        catch (Throwable $e) { echo ($p['sourceId'] ?? '?') . ': ' . ($e instanceof DiqRefused ? $e->getMessage() : 'folder not readable') . "\n"; }
    }
    exit(0);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') diq_reply(404, 'Not found');
try { $config = diq_config(); } catch (Throwable) { diq_reply(503, 'Preview is not configured'); }
$raw = (string)file_get_contents('php://input', false, null, 0, 16001);
if (strlen($raw) > 16000) diq_reply(413, 'Request too large');
$ts = (string)($_SERVER['HTTP_X_SFTP_TIMESTAMP'] ?? ''); $nonce = (string)($_SERVER['HTTP_X_SFTP_REQUEST'] ?? ''); $sig = (string)($_SERVER['HTTP_X_SFTP_SIGNATURE'] ?? '');
$expected = hash_hmac('sha256', "request.$ts.$nonce.$raw", $config['secret']);
if (!preg_match('/^\d{10}$/', $ts) || abs(time() - (int)$ts) > 60 || !preg_match('/^[a-f0-9-]{36}$/', $nonce) || !preg_match('/^[a-f0-9]{64}$/', $sig) || !hash_equals($expected, $sig) || !diq_once($config['stateDir'], $nonce)) {
    diq_reply(401, 'Preview authentication failed');
}
try {
    $request = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
    if (!is_array($request)) throw new RuntimeException('body');
    $policy = diq_policy($request, $config['sources']);
    $file = diq_pick($policy);
    $text = diq_read($file, 2000000);
    $meta = json_encode(['sourceId' => $policy['sourceId'], 'dealershipId' => $policy['dealershipId'], 'fileName' => $file['name'], 'bytes' => $file['size'], 'modifiedAt' => $file['mtime'] * 1000], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    $encoded = rawurlencode($meta);
    if (strlen($encoded) > 4000) throw new RuntimeException('name');
    diq_reply(200, $text, ['X-Sftp-Meta' => $encoded, 'X-Sftp-Signature' => hash_hmac('sha256', "response.$nonce.$meta.$text", $config['secret'])]);
} catch (DiqRefused $e) {
    diq_reply(422, $e->getMessage());
} catch (Throwable) {
    // Never return system details, paths or file contents.
    diq_reply(422, 'File preview failed; check folder access and UTF-8 file format');
}
