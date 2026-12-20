<?php
// Li.nk short link redirector (/l/{code}), ported from ./bulud.
// Li.nk short link: /l/{code} → redirects to the target and records the click. No sign-in needed.
//   Password-protected link: asks for the password first (a 60-second wait after 5 wrong attempts).
//   Paused / expired / click limit reached: a page that explains why.
// No IP is stored: device, OS, browser, referrer (site name only) and a daily salted hash.
require_once __DIR__ . '/includes/link.php';

const LINK_PW_FAILS = 5;
const LINK_PW_BLOCK = 60;

$code = (string) ($_GET['c'] ?? '');
$link = null;
if (preg_match('/^[A-Za-z0-9_-]{2,40}$/', $code)) {
    $st = db()->prepare('SELECT * FROM links WHERE code = ?');
    $st->execute([$code]);
    $link = $st->fetch() ?: null;
}

function link_page(string $title, string $text, string $icon = 'info', string $extra = '', int $status = 200): never
{
    http_response_code($status);
    $icons = [
        'info' => '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>',
        'lock' => '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
        'clock' => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        'pause' => '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    ];
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <?php require __DIR__ . '/includes/head.php'; ?>
    <meta name="robots" content="noindex">
    <title><?= e($title) ?> — <?= e(APP_NAME) ?></title>
    <style>
        .lg { min-height: 100%; display: grid; place-items: center; padding: 24px 16px; text-align: center; }
        .lg-card { width: min(420px, 100%); padding: 34px 26px; border: 1px solid var(--border); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-lg); }
        .lg-ic { display: inline-grid; place-items: center; width: 60px; height: 60px; border-radius: 18px; background: color-mix(in srgb, #f43f5e 13%, transparent); color: #f43f5e; }
        .lg-ic svg { width: 30px; height: 30px; }
        .lg h1 { margin: 16px 0 8px; font-size: 21px; }
        .lg p { margin: 0 0 20px; color: var(--muted); font-size: 14px; line-height: 1.6; }
        .lg form { display: grid; gap: 10px; text-align: left; }
        .lg input { width: 100%; height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); color: var(--text); font: 15px Inter, system-ui, sans-serif; outline: 0; box-sizing: border-box; }
        .lg input:focus { border-color: #f43f5e; box-shadow: 0 0 0 3px color-mix(in srgb, #f43f5e 16%, transparent); }
        .lg button, .lg a.lg-btn { display: inline-flex; align-items: center; justify-content: center; height: 44px; padding: 0 18px; border: 0; border-radius: 12px; background: #f43f5e; color: #fff; font: 600 15px Inter, system-ui, sans-serif; text-decoration: none; cursor: pointer; }
        .lg-err { margin: 0; color: var(--danger); font-size: 13px; font-weight: 600; }
    </style>
</head>
<body class="glow-bg noise">
<main class="lg">
    <div class="lg-card">
        <span class="lg-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><?= $icons[$icon] ?? $icons['info'] ?></svg></span>
        <h1><?= e($title) ?></h1>
        <p><?= $text ?></p>
        <?= $extra ?: '<a class="lg-btn" href="' . e(url()) . '">' . e(APP_NAME) . '</a>' ?>
    </div>
</main>
</body>
</html>
<?php
    exit;
}

if (!$link) link_page('Link not found', 'This short link does not exist or was deleted. Check the address.', 'info', '', 404);
$state = link_state($link);
if ($state === 'paused') link_page('Link paused', 'The owner has paused this link for now. Try again later.', 'pause', '', 410);
if ($state === 'expired') link_page('Link expired', 'This link was active until ' . e(date('d.m.Y H:i', strtotime($link['expires_at']))) . ' .', 'clock', '', 410);
if ($state === 'limit') link_page('Click limit reached', 'This link could be opened only ' . (int) $link['max_clicks'] . ' times.', 'clock', '', 410);

// Wrong password attempts are counted on the SERVER (link + salted hash of the address), so deleting cookies for a new session
// does not get around the limit. The IP itself is not stored. File: storage/.link-pw.json (old entries are removed automatically).
function link_pw_guard(int $id, ?bool $failed = null): int
{
    // Only the address counts (not the browser, which is easy to change); the IP itself is not stored, only a salted hash
    $key = $id . ':' . substr(hash('sha256', salt() . '|' . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 16);
    return throttle(APP_STORAGE . '/.link-pw.json', $key, $failed, LINK_PW_FAILS, LINK_PW_BLOCK);   // seconds still blocked
}

// Password
if ($link['password_hash'] !== null) {
    $err = '';
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
        if ($wait = link_pw_guard((int) $link['id'])) {
            $err = "Too many wrong attempts. Wait {$wait} seconds.";
        } elseif (password_verify((string) ($_POST['p'] ?? ''), $link['password_hash'])) {
            link_pw_guard((int) $link['id'], false);
            $ok = true;
        } else {
            $wait = link_pw_guard((int) $link['id'], true);
            $err = $wait ? "Too many wrong attempts. Wait {$wait} seconds." : 'Wrong password.';
        }
    }
    if (empty($ok)) {
        $form = '<form method="post" autocomplete="off"><input type="password" name="p" placeholder="Password" required>'
            . ($err ? '<p class="lg-err">' . e($err) . '</p>' : '') . '<button type="submit">Open</button></form>';
        link_page('This link is password protected', 'Enter the password from the link owner to continue.', 'lock', $form, $err ? 403 : 200);
    }
}

// Clicks: bots and link previews are not counted (but are redirected). The limit is atomic (simultaneous clicks cannot exceed it).
$ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
if (!link_is_bot($ua)) {
    $st = db()->prepare('UPDATE links SET clicks = clicks + 1 WHERE id = ? AND (max_clicks IS NULL OR clicks < max_clicks)');
    $st->execute([(int) $link['id']]);
    if ($st->rowCount() === 0) link_page('Click limit reached', 'This link could be opened only ' . (int) $link['max_clicks'] . ' times.', 'clock', '', 410);
    [$device, $os, $browser] = link_agent($ua);
    try {
        db()->prepare('INSERT INTO link_clicks (link_id, clicked_at, device, os, browser, referer, visitor) VALUES (?, NOW(), ?, ?, ?, ?, ?)')
            ->execute([(int) $link['id'], $device, $os, $browser, link_referer(), link_visitor()]);
    } catch (Throwable $e) { /* redirect even if the statistics could not be written */ }
}
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
header('Location: ' . $link['target_url'], true, 302);
exit;
