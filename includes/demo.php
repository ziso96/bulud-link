<?php
// Demo account, created with a new database only when config 'demo' is true (or APP_DEMO=1). Off by default: its password is public.
// It has a few short links (one with a password, one paused) and about a month of clicks for the statistics.

const DEMO_ACCOUNT = [
    'name'     => 'Demo User',
    'email'    => 'demo@link.test',
    'password' => 'demo-password',
];
const DEMO_LINK_PASSWORD = 'demo1234';   // password of the protected demo link

function demo_enabled(): bool
{
    return (bool) config('demo');
}

// The demo account's id, or 0 when there is none
function demo_user_id(): int
{
    if (!demo_enabled()) return 0;
    $st = db()->prepare('SELECT id FROM users WHERE email = ?');
    $st->execute([DEMO_ACCOUNT['email']]);
    return (int) $st->fetchColumn();
}

function demo_seed(PDO $pdo): void
{
    $pdo->prepare('INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
        ->execute([DEMO_ACCOUNT['name'], DEMO_ACCOUNT['email'], password_hash(DEMO_ACCOUNT['password'], PASSWORD_DEFAULT), now()]);
    $uid = (int) $pdo->lastInsertId();
    // [code, target, title, password, paused, weight of random clicks]
    $links = [
        ['tailwind', 'https://tailwindcss.com/docs', 'Tailwind CSS', null, false, 8],
        ['kotlin', 'https://kotlinlang.org/docs/home.html', 'Kotlin docs', null, false, 12],
        ['react', 'https://react.dev/learn', 'Learn React', null, true, 5],
        ['vue-guide', 'https://vuejs.org/guide/introduction.html', 'Vue 3 guide (protected)', DEMO_LINK_PASSWORD, false, 6],
        ['github', 'https://github.com/ziso96', 'GitHub profilim', null, false, 25],
        ['laravel12', 'https://laravel.com/docs/12.x/releases', 'Laravel 12 release notes', null, false, 40],
    ];
    $ins = $pdo->prepare('INSERT INTO links (user_id, code, custom, target_url, title, password_hash, paused, bytes, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)');
    $ids = [];
    foreach ($links as $i => [$code, $target, $title, $pass, $paused, $weight]) {
        $hash = $pass ? password_hash($pass, PASSWORD_DEFAULT) : null;
        $when = date('Y-m-d H:i:s', time() - (31 - $i) * 86400);
        $ins->execute([$uid, $code, $target, $title, $hash, $paused ? 1 : 0, strlen($code . $target . $title . $hash), $when, $when]);
        $ids[(int) $pdo->lastInsertId()] = $weight;
    }
    demo_add_clicks($pdo, $ids);
}

// About 30 days of random clicks for the given links: [link id => weight]
function demo_add_clicks(PDO $pdo, array $ids): int
{
    $devices = [['desktop', 'Windows', 'Chrome'], ['desktop', 'macOS', 'Safari'], ['desktop', 'Windows', 'Edge'], ['mobile', 'Android', 'Chrome'],
        ['mobile', 'iOS', 'Safari'], ['mobile', 'Android', 'Samsung'], ['tablet', 'iOS', 'Safari'], ['desktop', 'Linux', 'Firefox']];
    $referers = ['', '', 'linkedin.com', 'instagram.com', 'twitter.com', 'github.com', 't.me', 'google.com'];
    $ins = $pdo->prepare('INSERT INTO link_clicks (link_id, clicked_at, device, os, browser, referer, visitor) VALUES (?, ?, ?, ?, ?, ?, ?)');
    $total = 0;
    $pdo->beginTransaction();
    foreach ($ids as $id => $weight) {
        for ($d = 29; $d >= 0; $d--) {
            // a gentle upward trend, quieter weekends
            $weekend = in_array((int) date('N', time() - $d * 86400), [6, 7], true);
            $n = random_int(0, (int) ceil($weight * (0.4 + (30 - $d) / 40) * ($weekend ? 0.6 : 1) / 6));
            for ($i = 0; $i < $n; $i++) {
                [$dev, $os, $br] = $devices[array_rand($devices)];
                $t = strtotime(date('Y-m-d', time() - $d * 86400)) + random_int(7, 23) * 3600 + random_int(0, 3599);
                if ($t > time()) $t = time() - random_int(60, 3600);
                $ins->execute([$id, date('Y-m-d H:i:s', $t), $dev, $os, $br, $referers[array_rand($referers)], substr(md5((string) random_int(1, 400)), 0, 16)]);
                $total++;
            }
        }
        $pdo->prepare('UPDATE links SET clicks = (SELECT COUNT(*) FROM link_clicks WHERE link_id = ?) WHERE id = ?')->execute([$id, $id]);
    }
    $pdo->commit();
    return $total;
}
