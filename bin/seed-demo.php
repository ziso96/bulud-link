<?php
// The demo account is created automatically with a new database. This adds another ~30 days of
// random clicks to its links, for fuller charts:   php bin/seed-demo.php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit("CLI only\n");
require __DIR__ . '/../includes/link.php';

$uid = demo_user_id();
if (!$uid) exit("No demo account (it is created with a new database while 'demo' is on).\n");
$st = db()->prepare('SELECT id FROM links WHERE user_id = ?');
$st->execute([$uid]);
$ids = array_fill_keys(array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN)), 10);
echo demo_add_clicks(db(), $ids) . " clicks added. Sign in: " . DEMO_ACCOUNT['email'] . ' / ' . DEMO_ACCOUNT['password'] . "\n";
