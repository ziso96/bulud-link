<?php
// Li.nk — short links: helpers shared by the API (api/links.php) and the redirector (go.php, /l/{code})
require_once __DIR__ . '/app.php';

const LINK_MAX_TARGET = 2000;
// Words that cannot be taken as a custom name, so they never clash with the app's own paths
const LINK_RESERVED = ['api', 'assets', 'admin', 'login', 'logout', 'register', 'link', 'links', 'l', 'go', 'new', 'yeni',
    'storage', 'includes', 'docs', 'error', 'index', 'help', 'kömək', 'about', 'settings'];

function link_short_url(string $code): string
{
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    return $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . url('l/' . $code);
}

// Automatic code: 6 characters, without look-alikes (0/O, 1/l/I)
function link_new_code(): string
{
    $alph = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for ($len = 6; $len <= 9; $len++) {
        for ($try = 0; $try < 12; $try++) {
            $s = '';
            for ($i = 0; $i < $len; $i++) $s .= $alph[random_int(0, strlen($alph) - 1)];
            if (!link_code_taken($s)) return $s;
        }
    }
    throw new RuntimeException('Could not create a short code');
}

// Is the code taken? Case does not matter ("Menu" = "menu"): the column is COLLATE NOCASE
function link_code_taken(string $code, int $exceptId = 0): bool
{
    $st = db()->prepare('SELECT 1 FROM links WHERE code = ? AND id <> ?');
    $st->execute([$code, $exceptId]);
    return (bool) $st->fetchColumn();
}

// Custom name: 3–40 characters (letters, digits, "-" and "_"), not a reserved word. Error text or null.
function link_alias_error(string $a): ?string
{
    if (!preg_match('/^[A-Za-z0-9_-]{3,40}$/', $a)) return '3–40 characters: Latin letters, digits, "-" and "_".';
    if (in_array(strtolower($a), LINK_RESERVED, true)) return 'This name is reserved: choose another one.';
    return null;
}

// State: active | paused | expired | limit (click limit reached)
function link_state(array $r): string
{
    if ($r['paused']) return 'paused';
    if ($r['expires_at'] && strtotime($r['expires_at']) <= time()) return 'expired';
    if ($r['max_clicks'] !== null && (int) $r['clicks'] >= (int) $r['max_clicks']) return 'limit';
    return 'active';
}

function link_json(array $r): array
{
    return [
        'id' => (int) $r['id'], 'code' => $r['code'], 'custom' => (bool) $r['custom'], 'short' => link_short_url($r['code']),
        'target' => $r['target_url'], 'title' => $r['title'],
        'protected' => $r['password_hash'] !== null,
        'expires' => $r['expires_at'] ? date('c', strtotime($r['expires_at'])) : null,
        'max_clicks' => $r['max_clicks'] !== null ? (int) $r['max_clicks'] : null,
        'clicks' => (int) $r['clicks'], 'paused' => (bool) $r['paused'], 'state' => link_state($r),
        'bytes' => (int) $r['bytes'],
        'created' => date('c', strtotime($r['created_at'])), 'updated' => date('c', strtotime($r['updated_at'])),
    ];
}

// Only http(s) targets (no javascript:, data: …)
function link_valid_target(string $u): bool
{
    return strlen($u) <= LINK_MAX_TARGET && (bool) preg_match('~^https?://[^\s/$.?#][^\s]*$~i', $u);
}

// "Where from": the site name only (e.g. instagram.com), never the full address
function link_referer(): string
{
    $h = parse_url((string) ($_SERVER['HTTP_REFERER'] ?? ''), PHP_URL_HOST);
    if (!$h) return '';
    $h = strtolower(preg_replace('/^(www\.|m\.|l\.|lm\.)/', '', $h));
    return substr($h, 0, 100);
}

/* ---------- Click statistics ---------- */

// Device, operating system and browser from the user agent (approximate, statistics only)
function link_agent(string $ua): array
{
    $u = strtolower($ua);
    $device = preg_match('/ipad|tablet|(android(?!.*mobile))/', $u) ? 'tablet' : (preg_match('/mobi|iphone|ipod|android/', $u) ? 'mobile' : 'desktop');
    $os = match (true) {
        str_contains($u, 'iphone') || str_contains($u, 'ipad') || str_contains($u, 'ios') => 'iOS',
        str_contains($u, 'android') => 'Android',
        str_contains($u, 'windows') => 'Windows',
        str_contains($u, 'mac os') || str_contains($u, 'macintosh') => 'macOS',
        str_contains($u, 'linux') => 'Linux',
        default => 'Other',
    };
    $browser = match (true) {
        str_contains($u, 'opr/') || str_contains($u, 'opera') => 'Opera',
        str_contains($u, 'edg/') => 'Edge',
        str_contains($u, 'samsungbrowser') => 'Samsung',
        str_contains($u, 'yabrowser') => 'Yandex',
        str_contains($u, 'firefox') || str_contains($u, 'fxios') => 'Firefox',
        str_contains($u, 'crios') || str_contains($u, 'chrome') => 'Chrome',
        str_contains($u, 'safari') => 'Safari',
        default => 'Other',
    };
    return [$device, $os, $browser];
}

// Visitor id without storing the IP: 16 characters of hash(secret salt + IP + browser + day), for "unique clicks" only
function link_visitor(): string
{
    return substr(hash('sha256', salt() . '|' . ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . ($_SERVER['HTTP_USER_AGENT'] ?? '') . '|' . date('Y-m-d')), 0, 16);
}

// Link previews (messengers) and robots are redirected but not counted
function link_is_bot(string $ua): bool
{
    return $ua === '' || str_starts_with($ua, 'WhatsApp/') || (bool) preg_match('~bot\b|crawl|spider|slurp|facebookexternalhit|telegrambot|curl/|wget|python-|headlesschrome~i', $ua);
}
