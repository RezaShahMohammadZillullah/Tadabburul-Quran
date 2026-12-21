<?php
declare(strict_types=1);
// Unit test for the SQLite -> MySQL SQL translator. Run: php tests/php/sql_translate_test.php
require_once __DIR__ . '/../../public/api/db.php';

$cases = [
    ['INSERT OR IGNORE INTO academies(name) VALUES(?)', 'INSERT IGNORE INTO academies(name) VALUES(?)'],
    ['INSERT OR REPLACE INTO academy_prayer_cache(a) VALUES(?)', 'REPLACE INTO academy_prayer_cache(a) VALUES(?)'],
    ["SELECT ('U-' || printf('%06d',u.id)) AS ustad_id FROM users u", "SELECT ('U-' || LPAD(u.id,6,'0')) AS ustad_id FROM users u"],
    ["SET left_at=last_seen_at,duration_seconds=MAX(0,CAST(strftime('%s',last_seen_at) AS INTEGER)-CAST(strftime('%s',joined_at) AS INTEGER))",
     "SET left_at=last_seen_at,duration_seconds=GREATEST(0,CAST(UNIX_TIMESTAMP(REPLACE(REPLACE(last_seen_at,'T',' '),'Z','')) AS SIGNED)-CAST(UNIX_TIMESTAMP(REPLACE(REPLACE(joined_at,'T',' '),'Z','')) AS SIGNED))"],
    ['SELECT MAX(id) FROM users', 'SELECT MAX(id) FROM users'],
    ['ORDER BY u.display_name COLLATE NOCASE', 'ORDER BY u.display_name COLLATE utf8mb4_unicode_ci'],
    ["INSERT INTO s(a,b) VALUES(?,?) ON CONFLICT(academy_id) DO UPDATE SET a=excluded.a,b=excluded.b",
     "INSERT INTO s(a,b) VALUES(?,?) ON DUPLICATE KEY UPDATE a=VALUES(a),b=VALUES(b)"],
    ["INSERT INTO p(x) VALUES(?) ON CONFLICT(endpoint) DO NOTHING", "INSERT IGNORE INTO p(x) VALUES(?) "],
    ['SELECT * FROM users WHERE id = ?', 'SELECT * FROM users WHERE id = ?'],
];
$failed = 0;
foreach ($cases as [$in, $expected]) {
    $got = api_sql_to_mysql($in);
    if (trim($got) !== trim($expected)) { $failed++; echo "FAIL\n  in:  $in\n  got: $got\n  exp: $expected\n"; }
}
// duplicate detection helper
$e = new PDOException('SQLSTATE[23000]: Integrity constraint violation: 19 UNIQUE constraint failed: users.email');
if (!api_db_is_unique_violation($e)) { $failed++; echo "FAIL sqlite unique\n"; }
$m = new PDOException('x'); $m->errorInfo = ['23000', 1062, "Duplicate entry 'a' for key 'k'"];
if (!api_db_is_unique_violation($m)) { $failed++; echo "FAIL mysql unique\n"; }
if (api_db_is_unique_violation(new PDOException('other'))) { $failed++; echo "FAIL false positive\n"; }
echo $failed === 0 ? "OK " . count($cases) . " translation cases\n" : "$failed FAILED\n";
exit($failed === 0 ? 0 : 1);
