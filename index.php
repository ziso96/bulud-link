<?php
require_once __DIR__ . '/includes/link.php';
$user = require_login();          // not signed in → sign-in page
$currentModule = 'link';
$usage = usage_json((int) $user['id']);

$ico = fn(string $d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' . $d . '</svg>';
?>
<!DOCTYPE html>
<html lang="az">
<head>
    <?php require __DIR__ . '/includes/head.php'; ?>
    <title>Li.nk — <?= e(APP_NAME) ?></title>
    <meta name="csrf-token" content="<?= e(csrf_token()) ?>">
    <meta name="api-base" content="<?= e(url('api/')) ?>">
    <!-- qr.css — the shared interface styles of ./bulud's QR and Li.nk modules; link.css — Li.nk's own colour and elements -->
    <link rel="stylesheet" href="<?= asset('assets/css/qr.css') ?>">
    <link rel="stylesheet" href="<?= asset('assets/css/link.css') ?>">
</head>
<body>
<div class="qr-app lk-app" id="app">
    <header class="qr-top anim-down">
        <button type="button" class="qr-icon qr-menu-btn" id="menuBtn" aria-label="Menyu"><?= $ico('<path d="M4 6h16M4 12h16M4 18h16"/>') ?></button>
        <a href="<?= url() ?>" class="mod-brand" title="My links">
            <svg class="brand-logo logo-draw" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path pathLength="100" d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
            <?= brand_name() ?> <small class="mod-brand-tag">Li.nk</small>
        </a>
        <span class="qr-gap"></span>
        <?php require __DIR__ . '/includes/top-actions.php'; ?>
    </header>

    <div class="qr-body">
        <aside class="qr-side" id="side">
            <nav class="qr-nav">
                <a href="#linkler" class="qr-nav-item is-new" data-nav="yeni" id="newLink"><span class="qr-nav-ic"><?= $ico('<path d="M12 5v14M5 12h14"/>') ?></span><span class="qr-nav-lbl">Shorten a link</span></a>
                <a href="#linkler" class="qr-nav-item" data-nav="linkler"><span class="qr-nav-ic"><?= $ico('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>') ?></span><span class="qr-nav-lbl">My links</span><em id="cntAll"></em></a>
                <a href="#toplu" class="qr-nav-item" data-nav="toplu"><span class="qr-nav-ic"><?= $ico('<path d="M4 6h16M4 12h16M4 18h10"/>') ?></span><span class="qr-nav-lbl">Bulk shortening</span></a>
            </nav>
            <a href="#yaddas" class="qr-storage" id="storageBox" data-level="<?= e($usage['level']) ?>" title="Detailed storage breakdown">
                <div class="qr-storage-head"><span>Storage</span><span id="storageText"><?= e(format_bytes($usage['used'])) ?> / <?= e(format_bytes($usage['quota'])) ?></span></div>
                <div class="qr-progress"><i id="storageBar" style="width:<?= min(100, $usage['percent']) ?>%"></i></div>
                <div class="qr-storage-foot" id="storageFoot"><?= e($usage['percent']) ?>% used · <?= e(format_bytes($usage['free'])) ?> free</div>
            </a>
        </aside>
        <main class="qr-main" id="main">
            <div id="view"></div>
        </main>
    </div>
</div>

<div class="qr-dlg-wrap" id="dlg" hidden></div>
<div class="qr-pop" id="pop" hidden></div>
<div class="qr-toasts" id="toasts" aria-live="polite"></div>

<script src="<?= asset('assets/js/datepicker.js') ?>" defer></script>
<script src="<?= asset('assets/js/link.js') ?>"></script>
</body>
</html>
