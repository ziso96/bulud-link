<?php
// Li.nk API (ported from ./bulud; SQLite)
//   GET  ?action=state                    → links, storage, modules, short link base
//   GET  ?action=check&alias=…&id=…        → is the custom name available
//   GET  ?action=stats&id=…&days=30        → click statistics
//   POST create  target, alias?, title?, password?, expires?, max_clicks?
//   POST update  id, target, alias?, title?, password_mode(keep|set|remove), password?, expires?, max_clicks?
//   POST pause   id, paused(0|1)           ;  delete ids(JSON)
//   POST bulk    items(JSON [{target, alias?, title?}])  → a result for every line
require_once __DIR__ . '/../includes/link.php';

$user = api_user();
$uid = (int) $user['id'];
$action = (string) ($_GET['action'] ?? $_POST['action'] ?? '');

function link_find(int $uid, int $id): array
{
    $st = db()->prepare('SELECT * FROM links WHERE id = ? AND user_id = ?');
    $st->execute([$id, $uid]);
    return $st->fetch() ?: json_error('Link not found.', 404);
}

// Validate the form fields: an error message or clean values
function link_fields(array $in, int $exceptId = 0): array
{
    $target = trim((string) ($in['target'] ?? ''));
    if ($target !== '' && !preg_match('~^[a-z][a-z0-9+.-]*://~i', $target)) $target = 'https://' . $target;
    if (!link_valid_target($target)) return ['error' => 'Enter a valid link (starting with http:// or https://).'];
    // The host must be real: a dotted domain (example.com), localhost or an IP, so a word like "not-a-link" is not a link
    $host = (string) parse_url($target, PHP_URL_HOST);
    if (!preg_match('/\.[^.\d][^.]*$|^localhost$/iu', rtrim($host, '.')) && !filter_var(trim($host, '[]'), FILTER_VALIDATE_IP)) {
        return ['error' => 'This is not a link: it needs a domain name (e.g. example.com).'];
    }
    // Redirecting to our own short link could loop forever
    if (preg_match('~/l/[A-Za-z0-9_-]+/?$~', parse_url($target, PHP_URL_PATH) ?? '') && parse_url($target, PHP_URL_HOST) === ($_SERVER['HTTP_HOST'] ?? '')) {
        return ['error' => 'A short link cannot be shortened again.'];
    }
    $alias = trim((string) ($in['alias'] ?? ''));
    if ($alias !== '') {
        if ($e = link_alias_error($alias)) return ['error' => $e];
        if (link_code_taken($alias, $exceptId)) return ['error' => "«{$alias}» is already taken: choose another name."];
    }
    $title = trim(mb_substr((string) ($in['title'] ?? ''), 0, 200));
    $expires = null;
    if (!empty($in['expires'])) {
        $t = strtotime((string) $in['expires']);
        if (!$t) return ['error' => 'Invalid expiry date.'];
        $expires = date('Y-m-d H:i:s', $t);
    }
    $max = null;
    if (isset($in['max_clicks']) && $in['max_clicks'] !== '' && $in['max_clicks'] !== null) {
        $max = filter_var($in['max_clicks'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100000000]]);
        if ($max === false) return ['error' => 'The click limit must be a positive whole number.'];
    }
    return compact('target', 'alias', 'title', 'expires', 'max');
}

function link_quota(int $uid, int $delta): void
{
    if ($delta <= 0) return;
    $used = user_usage($uid);
    $quota = user_quota($uid);
    if ($used + $delta > $quota) quota_error($uid, $used, $quota, $delta);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    api_release_session();
    if ($action === 'state') {
        $st = db()->prepare('SELECT * FROM links WHERE user_id = ? ORDER BY created_at DESC, id DESC');
        $st->execute([$uid]);
        json_out(['ok' => true, 'links' => array_map('link_json', $st->fetchAll()), 'short_base' => link_short_url(''),
            'usage' => usage_json($uid), 'modules' => usage_modules($uid)]);
    }
    if ($action === 'check') {
        $a = trim((string) ($_GET['alias'] ?? ''));
        $e = link_alias_error($a) ?? (link_code_taken($a, (int) ($_GET['id'] ?? 0)) ? 'This name is already taken.' : null);
        json_out(['ok' => true, 'available' => $e === null, 'error' => $e]);
    }
    if ($action === 'stats') {
        $l = link_find($uid, (int) ($_GET['id'] ?? 0));
        $days = max(7, min(365, (int) ($_GET['days'] ?? 30)));
        $id = (int) $l['id'];
        $q = function (string $sql, array $args = []) use ($id) { $st = db()->prepare($sql); $st->execute([$id, ...$args]); return $st->fetchAll(); };
        $tot = $q('SELECT COUNT(*) total, COUNT(DISTINCT visitor) uniq, SUM(clicked_at >= CURDATE()) today, SUM(clicked_at >= DAYS_AGO(7)) week, MAX(clicked_at) last FROM link_clicks WHERE link_id = ?')[0];
        $daily = $q('SELECT DATE(clicked_at) d, COUNT(*) c, COUNT(DISTINCT visitor) u FROM link_clicks WHERE link_id = ? AND clicked_at >= DATE(DAYS_AGO(?)) GROUP BY DATE(clicked_at)', [$days - 1]);
        $group = fn(string $col) => array_map(fn($r) => ['name' => $r['k'], 'count' => (int) $r['c']], $q("SELECT $col k, COUNT(*) c FROM link_clicks WHERE link_id = ? GROUP BY $col ORDER BY c DESC LIMIT 8"));
        $hours = $q('SELECT HOUR(clicked_at) h, COUNT(*) c FROM link_clicks WHERE link_id = ? GROUP BY HOUR(clicked_at)');
        json_out([
            'ok' => true, 'days' => $days, 'link' => link_json($l),
            'total' => (int) $tot['total'], 'unique' => (int) $tot['uniq'], 'today' => (int) $tot['today'], 'week' => (int) $tot['week'],
            'last' => $tot['last'] ? date('c', strtotime($tot['last'])) : null,
            'daily' => array_map(fn($r) => ['date' => $r['d'], 'count' => (int) $r['c'], 'unique' => (int) $r['u']], $daily),
            'devices' => $group('device'), 'os' => $group('os'), 'browsers' => $group('browser'), 'referers' => $group('referer'),
            'hours' => array_map(fn($r) => ['hour' => (int) $r['h'], 'count' => (int) $r['c']], $hours),
        ]);
    }
    json_error('Unknown action.');
}

api_require_post_csrf();
api_release_session();

// Create a new link (shared by create and bulk). Result: link_json or ['error' => …]
function link_create(int $uid, array $in): array
{
    $f = link_fields($in);
    if (isset($f['error'])) return $f;
    if ($f['expires'] && strtotime($f['expires']) <= time()) return ['error' => 'The expiry date must be in the future.'];
    $code = $f['alias'] !== '' ? $f['alias'] : link_new_code();
    $pass = (string) ($in['password'] ?? '');
    if ($pass !== '' && mb_strlen($pass) < 4) return ['error' => 'The password must be at least 4 characters.'];
    $hash = $pass !== '' ? password_hash($pass, PASSWORD_DEFAULT) : null;
    $bytes = strlen($code) + strlen($f['target']) + strlen($f['title']) + strlen((string) $hash);
    try {
        db()->prepare('INSERT INTO links (user_id, code, custom, target_url, title, password_hash, expires_at, max_clicks, bytes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())')
            ->execute([$uid, $code, $f['alias'] !== '' ? 1 : 0, $f['target'], $f['title'], $hash, $f['expires'], $f['max'], $bytes]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') return ['error' => "«{$code}» is already taken: choose another name."];
        throw $e;
    }
    return link_json(link_find($uid, (int) db()->lastInsertId()));
}

switch ($action) {
    case 'create': {
        link_quota($uid, 2500);
        $r = link_create($uid, $_POST);
        if (isset($r['error'])) json_error($r['error']);
        json_out(['ok' => true, 'link' => $r, 'usage' => usage_json($uid)]);
    }
    case 'update': {
        $old = link_find($uid, (int) ($_POST['id'] ?? 0));
        $f = link_fields($_POST, (int) $old['id']);
        if (isset($f['error'])) json_error($f['error']);
        $code = $f['alias'] !== '' ? $f['alias'] : $old['code'];
        $hash = $old['password_hash'];
        $mode = (string) ($_POST['password_mode'] ?? 'keep');
        if ($mode === 'remove') $hash = null;
        elseif ($mode === 'set') {
            $p = (string) ($_POST['password'] ?? '');
            if (mb_strlen($p) < 4) json_error('The password must be at least 4 characters.');
            $hash = password_hash($p, PASSWORD_DEFAULT);
        }
        $bytes = strlen($code) + strlen($f['target']) + strlen($f['title']) + strlen((string) $hash);
        link_quota($uid, $bytes - (int) $old['bytes']);
        try {
            db()->prepare('UPDATE links SET code = ?, custom = ?, target_url = ?, title = ?, password_hash = ?, expires_at = ?, max_clicks = ?, bytes = ?, updated_at = NOW() WHERE id = ? AND user_id = ?')
                ->execute([$code, $code !== $old['code'] ? 1 : (int) $old['custom'], $f['target'], $f['title'], $hash, $f['expires'], $f['max'], $bytes, (int) $old['id'], $uid]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') json_error("«{$code}» is already taken: choose another name.");
            throw $e;
        }
        json_out(['ok' => true, 'link' => link_json(link_find($uid, (int) $old['id'])), 'usage' => usage_json($uid)]);
    }
    case 'pause': {
        $l = link_find($uid, (int) ($_POST['id'] ?? 0));
        db()->prepare('UPDATE links SET paused = ?, updated_at = NOW() WHERE id = ?')->execute([!empty($_POST['paused']) ? 1 : 0, (int) $l['id']]);
        json_out(['ok' => true, 'link' => link_json(link_find($uid, (int) $l['id']))]);
    }
    case 'delete': {
        $ids = array_values(array_unique(array_filter(array_map('intval', (array) json_decode((string) ($_POST['ids'] ?? '[]'), true)))));
        if (!$ids || count($ids) > 5000) json_error('No links selected.');
        $in = implode(',', array_fill(0, count($ids), '?'));
        $st = db()->prepare("DELETE FROM links WHERE user_id = ? AND id IN ($in)");
        $st->execute([$uid, ...$ids]);
        json_out(['ok' => true, 'deleted' => $st->rowCount(), 'usage' => usage_json($uid)]);
    }
    case 'bulk': {
        $items = json_decode((string) ($_POST['items'] ?? '[]'), true);
        if (!is_array($items) || !$items || count($items) > 500) json_error('The list is empty or has more than 500 lines.');
        link_quota($uid, count($items) * 2500);
        $out = [];
        foreach ($items as $it) {
            $r = is_array($it) ? link_create($uid, ['target' => $it['target'] ?? '', 'alias' => $it['alias'] ?? '', 'title' => $it['title'] ?? '']) : ['error' => 'Invalid line.'];
            $out[] = isset($r['error']) ? ['ok' => false, 'error' => $r['error']] : ['ok' => true, 'link' => $r];
        }
        json_out(['ok' => true, 'results' => $out, 'usage' => usage_json($uid)]);
    }
}
json_error('Unknown action.');
