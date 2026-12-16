<?php
// Hidden stats page: stats/view.php?k=KEY. Without the right key it is a 404.
require __DIR__ . '/config.php';
$k = isset($_GET['k']) ? (string)$_GET['k'] : '';
if (!function_exists('hash_equals') || !hash_equals($STATS_KEY, $k)) {
    http_response_code(404);
    echo "<!DOCTYPE html><title>404 Not Found</title><h1>Not Found</h1>";
    exit;
}
date_default_timezone_set('America/Toronto');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
// Opening this page marks this browser as yours, so your own visits are not counted.
setcookie('icon_stats_ignore', '1', time() + 5 * 365 * 86400, '/');

$days = array(); $all = array(); $pages = array(); $refs = array(); $views = 0;
foreach (glob(__DIR__ . '/data/*.log') ?: array() as $f) {
    foreach (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $l) {
        $c = explode("\t", $l);
        if (count($c) < 4) continue;
        list($t, $id, $p, $r) = $c;
        $d = substr($t, 0, 10);
        $views++;
        $all[$id] = true;
        if (!isset($days[$d])) $days[$d] = array('u' => array(), 'v' => 0);
        $days[$d]['u'][$id] = true; $days[$d]['v']++;
        $pages[$p][$id] = true;
        if ($r !== '-') $refs[$r][$id] = true;
    }
}
krsort($days);
$today = date('Y-m-d');
function h($s) { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }
$names = array('home' => 'Landing page', 'sim' => 'Simulator');
?><!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ICON Simulator visitors</title>
<script>
// Dark mode: saved in this browser ("icon-stats-theme"); until a choice is made it follows the system setting.
(function () {
    var KEY = 'icon-stats-theme', root = document.documentElement;
    var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    function saved() { try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : null; } catch (e) { return null; } }
    function current() { return saved() || (mq && mq.matches ? 'dark' : 'light'); }
    function apply() {
        var t = current();
        root.setAttribute('data-theme', t);
        var b = document.getElementById('theme-toggle');
        if (b) b.textContent = t === 'dark' ? 'Light mode' : 'Dark mode'; // names what a click does
    }
    apply();
    if (mq) { var f = function () { if (!saved()) apply(); }; if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); }
    document.addEventListener('DOMContentLoaded', function () {
        apply();
        document.getElementById('theme-toggle').addEventListener('click', function () {
            try { localStorage.setItem(KEY, current() === 'dark' ? 'light' : 'dark'); } catch (e) {}
            apply();
        });
    });
})();
</script>
<style>
:root{--bg:#fff;--fg:#111;--strong:#000;--muted:#555;--faint:#666;--line:#ddd;--btn:#f2f2f2;--btn-line:#ccc;color-scheme:light}
html[data-theme="dark"]{--bg:#16191d;--fg:#e4e4e4;--strong:#fff;--muted:#a8a8a8;--faint:#9a9a9a;--line:#33383f;--btn:#23272d;--btn-line:#444b54;color-scheme:dark}
html{background:var(--bg)}
body{font:15px/1.5 system-ui,sans-serif;max-width:640px;margin:2em auto;padding:0 1em;color:var(--fg)}
.top{display:flex;align-items:center;justify-content:space-between;gap:1em}
#theme-toggle{font:inherit;font-size:13px;color:var(--fg);background:var(--btn);border:1px solid var(--btn-line);border-radius:999px;padding:4px 12px;cursor:pointer;white-space:nowrap}
#theme-toggle::before{content:"\263E\00a0"}
html[data-theme="dark"] #theme-toggle::before{content:"\2600\00a0"}
.big{display:flex;gap:2em;margin:1em 0 2em}.big div{font-size:13px;color:var(--muted)}.big b{display:block;font-size:34px;color:var(--strong)}
table{border-collapse:collapse;width:100%;margin-bottom:2em}td,th{padding:4px 8px;border-bottom:1px solid var(--line);text-align:left}
td.n,th.n{text-align:right}small{color:var(--faint)}
</style></head><body>
<div class="top"><h1>ICON Simulator visitors</h1>
<button type="button" id="theme-toggle" title="Switch between a dark and a light page">Dark mode</button></div>
<div class="big">
<div><b><?= count($all) ?></b>unique visitors, all time</div>
<div><b><?= isset($days[$today]) ? count($days[$today]['u']) : 0 ?></b>unique today</div>
<div><b><?= $views ?></b>page loads</div>
</div>
<h2>By day</h2>
<table><tr><th>Day</th><th class="n">Unique</th><th class="n">Page loads</th></tr>
<?php foreach ($days as $d => $x): ?><tr><td><?= h($d) ?></td><td class="n"><?= count($x['u']) ?></td><td class="n"><?= $x['v'] ?></td></tr>
<?php endforeach; ?></table>
<h2>By page</h2>
<table><tr><th>Page</th><th class="n">Unique</th></tr>
<?php foreach ($pages as $p => $x): ?><tr><td><?= h(isset($names[$p]) ? $names[$p] : $p) ?></td><td class="n"><?= count($x) ?></td></tr>
<?php endforeach; ?></table>
<h2>Came from</h2>
<?php uasort($refs, function ($a, $b) { return count($b) - count($a); }); ?>
<table><tr><th>Site</th><th class="n">Unique</th></tr>
<?php foreach ($refs as $r => $x): ?><tr><td><?= h($r) ?></td><td class="n"><?= count($x) ?></td></tr>
<?php endforeach; ?></table>
<p><small>A visitor is one browser on one network (salted hash of IP address and browser; neither is stored). Bots and link previews that do not run JavaScript are not counted, nor is this browser once you have opened this page. Times are Toronto time.</small></p>
</body></html>
