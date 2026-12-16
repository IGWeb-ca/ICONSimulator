<?php
// Hidden visitor counter. The pages call this once per load; it appends one
// line to data/YYYY-MM.log: time, hashed visitor id, page, referrer host.
// No IP address or user agent is stored, only a salted hash of the two.
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
http_response_code(204);
if (!empty($_COOKIE['icon_stats_ignore'])) exit;          // the owner's own browsers
require __DIR__ . '/config.php';
date_default_timezone_set('America/Toronto');

$ua = isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '';
if ($ua === '' || preg_match('/bot|crawl|spider|slurp|facebookexternalhit|preview|headless/i', $ua)) exit;
$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';

$page = isset($_GET['p']) ? preg_replace('/[^a-z0-9-]/', '', strtolower(substr($_GET['p'], 0, 20))) : '';
$ref  = isset($_GET['r']) ? preg_replace('/[^a-z0-9.-]/', '', strtolower(substr($_GET['r'], 0, 80))) : '';
$id   = substr(hash('sha256', $STATS_SALT . '|' . $ip . '|' . $ua), 0, 16);

$line = date('Y-m-d H:i:s') . "\t" . $id . "\t" . ($page !== '' ? $page : '-') . "\t" . ($ref !== '' ? $ref : '-') . "\n";
@file_put_contents(__DIR__ . '/data/' . date('Y-m') . '.log', $line, FILE_APPEND | LOCK_EX);
