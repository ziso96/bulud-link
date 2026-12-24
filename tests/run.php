<?php
// Integration tests: php tests/run.php   (needs only PHP 8.2+ with pdo_sqlite)
// The built-in server has no .htaccess, so short links are opened as go.php?c={code} (Apache maps /l/{code} to it).
declare(strict_types=1);
require __DIR__ . '/lib.php';

$api = fn(array $form, string $csrf) => T::json('POST', 'api/links.php', $form, $csrf);
$UA_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';

T::start(demo: true);
try {
    echo "Access\n";
    T::eq(401, T::json('GET', 'api/links.php?action=state')['_status'], 'API answers 401 without a session');
    [, $h] = T::http('GET', 'login.php');
    T::eq('nosniff', $h['x-content-type-options'] ?? null, 'MIME sniffing is off');
    T::ok(str_contains($h['content-security-policy'] ?? '', "frame-ancestors 'self'"), 'other sites cannot frame the app');
    $csrf = T::login('ana@example.test', 'correct-horse', true);

    echo "Create\n";
    $l = $api(['action' => 'create', 'target' => 'example.com/docs?a=1', 'title' => 'Docs'], $csrf);
    T::ok($l['ok'] && $l['link']['target'] === 'https://example.com/docs?a=1', 'scheme is added to a bare address');
    T::ok((bool) preg_match('/^[a-km-zA-HJ-NP-Z2-9]{6}$/', $l['link']['code']), 'automatic code has 6 unambiguous characters');
    T::eq(403, T::json('POST', 'api/links.php', ['action' => 'create', 'target' => 'https://a.example'])['_status'], 'POST without CSRF token is refused');
    foreach ([
        ['javascript:alert(1)', 'javascript: target'],
        ['not-a-link', 'a word without a domain'],
        ['ftp://example.com/file', 'a non-http scheme'],
    ] as [$target, $what]) T::eq(400, $api(['action' => 'create', 'target' => $target], $csrf)['_status'], "refuses $what");
    $own = $api(['action' => 'create', 'target' => 'https://example.com/menu', 'alias' => 'Menu'], $csrf);
    T::ok($own['ok'] && $own['link']['custom'], 'custom name is accepted');
    T::eq(400, $api(['action' => 'create', 'target' => 'https://example.com', 'alias' => 'menu'], $csrf)['_status'], 'names are unique regardless of case');
    T::eq(400, $api(['action' => 'create', 'target' => 'https://example.com', 'alias' => 'login'], $csrf)['_status'], 'reserved names are refused');
    T::eq(400, $api(['action' => 'create', 'target' => 'https://example.com', 'alias' => 'a b'], $csrf)['_status'], 'names with spaces are refused');
    T::eq(400, $api(['action' => 'create', 'target' => 'https://example.com', 'expires' => '2001-01-01 10:00'], $csrf)['_status'], 'expiry must be in the future');
    $chk = T::json('GET', 'api/links.php?action=check&alias=MENU');
    T::ok($chk['ok'] && !$chk['available'], 'name check reports a taken name');

    $bulk = $api(['action' => 'bulk', 'items' => json_encode([['target' => 'https://one.example'], ['target' => 'nope'], ['target' => 'https://two.example', 'alias' => 'two']])], $csrf);
    T::eq([true, false, true], array_column($bulk['results'], 'ok'), 'bulk shortening reports each line');

    echo "Redirect\n";
    [$s, $h] = T::http('GET', 'go.php?c=menu', [], ['ua' => $UA_PHONE, 'Referer' => 'https://www.instagram.com/p/123']);
    T::ok($s === 302 && $h['location'] === 'https://example.com/menu', 'short link redirects (any case)');
    T::eq('no-referrer', $h['referrer-policy'] ?? null, 'the target does not learn the short link');
    T::eq(404, T::http('GET', 'go.php?c=missing')[0], 'unknown code → 404');
    [$s, $h] = T::http('GET', 'l/two');
    T::ok($s === 302 && $h['location'] === 'https://two.example', '/l/{code} address works');
    foreach (['storage/app.sqlite', 'includes/link.php', 'bin/seed-demo.php'] as $p) T::eq(404, T::http('GET', $p)[0], "$p is not served");
    [$s] = T::http('GET', 'go.php?c=menu', [], ['ua' => 'curl/8.0']);
    T::eq(302, $s, 'robots are redirected too');
    $stats = T::json('GET', 'api/links.php?action=stats&id=' . $own['link']['id']);
    T::eq(1, $stats['total'], '…but only the real visit is counted');
    T::eq([['name' => 'mobile', 'count' => 1]], $stats['devices'], 'device is recorded');
    T::eq([['name' => 'instagram.com', 'count' => 1]], $stats['referers'], 'only the referring site name is kept');
    T::eq(1, $stats['today'], 'today\'s clicks');
    T::eq(1, $stats['week'], 'this week\'s clicks');
    T::eq(date('Y-m-d'), $stats['daily'][0]['date'] ?? null, 'daily series');
    T::eq((int) date('G'), $stats['hours'][0]['hour'] ?? null, 'hour of day');
    $db = new PDO('sqlite:' . T::$db);
    T::eq(0, (int) $db->query("SELECT COUNT(*) FROM link_clicks WHERE visitor LIKE '%127.0.0.1%' OR referer LIKE '%/p/%'")->fetchColumn(), 'no IP address and no full referrer in the database');

    echo "Limits and states\n";
    $lim = $api(['action' => 'create', 'target' => 'https://limited.example', 'max_clicks' => 2], $csrf)['link'];
    T::eq(302, T::http('GET', 'go.php?c=' . $lim['code'])[0], 'click 1 of 2');
    T::eq(302, T::http('GET', 'go.php?c=' . $lim['code'])[0], 'click 2 of 2');
    T::eq(410, T::http('GET', 'go.php?c=' . $lim['code'])[0], 'click 3 → limit reached');
    T::eq('limit', array_column(T::json('GET', 'api/links.php?action=state')['links'], null, 'id')[$lim['id']]['state'], 'state shows the limit');
    $api(['action' => 'pause', 'id' => $l['link']['id'], 'paused' => 1], $csrf);
    T::eq(410, T::http('GET', 'go.php?c=' . $l['link']['code'])[0], 'paused link answers 410');
    $api(['action' => 'pause', 'id' => $l['link']['id'], 'paused' => 0], $csrf);
    T::eq(302, T::http('GET', 'go.php?c=' . $l['link']['code'])[0], 'resumed link redirects again');
    $db->prepare('UPDATE links SET expires_at = ? WHERE id = ?')->execute([date('Y-m-d H:i:s', time() - 60), $l['link']['id']]);
    T::eq(410, T::http('GET', 'go.php?c=' . $l['link']['code'])[0], 'expired link answers 410');

    echo "Password\n";
    $pw = $api(['action' => 'create', 'target' => 'https://secret.example', 'password' => 'open-sesame'], $csrf)['link'];
    T::ok($pw['protected'], 'link is marked as protected');
    [$s, , $body] = T::http('GET', 'go.php?c=' . $pw['code']);
    T::ok($s === 200 && str_contains($body, 'type="password"'), 'protected link asks for the password');
    T::eq(403, T::http('POST', 'go.php?c=' . $pw['code'], ['p' => 'wrong'])[0], 'wrong password → 403');
    [$s, $h] = T::http('POST', 'go.php?c=' . $pw['code'], ['p' => 'open-sesame']);
    T::ok($s === 302 && $h['location'] === 'https://secret.example', 'right password → redirect');
    for ($i = 0; $i < 5; $i++) [, , $body] = T::http('POST', 'go.php?c=' . $pw['code'], ['p' => 'wrong']);
    T::ok(str_contains($body, 'Wait'), 'five wrong passwords → a wait');
    T::eq(403, T::http('POST', 'go.php?c=' . $pw['code'], ['p' => 'open-sesame'])[0], 'even the right password waits');
    $u = $api(['action' => 'update', 'id' => $pw['id'], 'target' => 'https://secret.example', 'password_mode' => 'remove'], $csrf);
    T::ok($u['ok'] && !$u['link']['protected'], 'password can be removed');

    echo "Edit and delete\n";
    $e = $api(['action' => 'update', 'id' => $own['link']['id'], 'target' => 'https://example.com/new-menu', 'alias' => 'menu-2025', 'title' => 'Menu', 'password_mode' => 'keep'], $csrf);
    T::ok($e['ok'] && $e['link']['code'] === 'menu-2025', 'name and target can be changed');
    T::eq(404, T::http('GET', 'go.php?c=menu')[0], 'the old name no longer works');
    T::eq(400, $api(['action' => 'update', 'id' => $own['link']['id'], 'target' => 'https://example.com', 'alias' => 'two', 'password_mode' => 'keep'], $csrf)['_status'], 'cannot take another link\'s name');

    echo "Demo account\n";
    T::forget();
    [, , $page] = T::http('GET', 'login.php');
    T::ok(str_contains($page, 'demo@link.test') && str_contains($page, 'demo-password'), 'sign-in page shows the demo account');
    T::login('demo@link.test', 'demo-password');
    $demoLinks = T::json('GET', 'api/links.php?action=state')['links'];
    T::eq(6, count($demoLinks), 'demo account has its links');
    T::ok(array_sum(array_column($demoLinks, 'clicks')) > 0, '…with click statistics');
    T::eq(302, T::http('POST', 'l/vue-guide', ['p' => 'demo1234'])[0], 'the protected demo link opens with demo1234');
    T::forget();
    T::login('ana@example.test', 'correct-horse');
    [, , $app] = T::http('GET', '');
    preg_match('/name="csrf-token" content="([^"]+)"/', $app, $m);
    $csrf = $m[1];

    echo "Isolation\n";
    T::forget();
    $csrf2 = T::login('bob@example.test', 'another-pass', true);
    T::eq([], T::json('GET', 'api/links.php?action=state')['links'], 'second user sees none of the first user\'s links');
    T::eq(404, T::json('GET', 'api/links.php?action=stats&id=' . $own['link']['id'])['_status'], 'nor their statistics');
    T::eq(0, $api(['action' => 'delete', 'ids' => json_encode([$own['link']['id']])], $csrf2)['deleted'], 'nor can delete them');
    T::forget();
    T::login('ana@example.test', 'correct-horse');
    $before = count(T::json('GET', 'api/links.php?action=state')['links']);
    [, , $app] = T::http('GET', '');
    preg_match('/name="csrf-token" content="([^"]+)"/', $app, $m);
    $d = $api(['action' => 'delete', 'ids' => json_encode([$own['link']['id']])], $m[1]);
    T::ok($d['deleted'] === 1 && count(T::json('GET', 'api/links.php?action=state')['links']) === $before - 1, 'owner deletes a link');
    T::eq(0, (int) $db->query('SELECT COUNT(*) FROM link_clicks WHERE link_id = ' . (int) $own['link']['id'])->fetchColumn(), 'its clicks go with it');

    echo "Demo account is off by default\n";
    T::stop();
    T::forget();
    T::start();
    [, , $page] = T::http('GET', 'login.php');
    T::ok(!str_contains($page, 'demo@link.test') && !str_contains($page, 'demo-password'), 'a new installation does not offer the demo account');
    $pdo = new PDO('sqlite:' . T::$db);
    T::eq(0, (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(), 'and does not create it');
    $pdo->prepare('INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
        ->execute(['Demo User', 'demo@link.test', password_hash('demo-password', PASSWORD_DEFAULT), date('Y-m-d H:i:s')]);
    $pdo = null;
    [, , $page] = T::http('GET', 'login.php');
    preg_match('/name="_csrf" value="([^"]+)"/', $page, $m);
    [$s, , $body] = T::http('POST', 'login.php', ['_csrf' => $m[1], 'm' => 'login', 'email' => 'demo@link.test', 'password' => 'demo-password']);
    T::ok($s === 200 && str_contains($body, 'Wrong email or password'), 'a demo account left in an older database cannot sign in');
} catch (Throwable $e) {
    T::ok(false, 'unexpected: ' . $e->getMessage());
}
$db = null;   // close the file so the temporary folder can be removed (Windows keeps open files)
T::done();
