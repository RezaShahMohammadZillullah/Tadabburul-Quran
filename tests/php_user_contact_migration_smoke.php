<?php
declare(strict_types=1);

$root = $argv[1] ?? dirname(__DIR__);
$dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'tadabbur-user-migration-' . bin2hex(random_bytes(5));
if (!mkdir($dir, 0700, true) && !is_dir($dir)) {
    throw new RuntimeException('Could not create migration smoke-test directory.');
}
putenv('TADABBUR_DATA_DIR=' . $dir);
putenv('TADABBUR_ENTERPRISE_ENABLED=1');
putenv('TADABBUR_ADMIN_BOOTSTRAP_KEY=migration-smoke-only');
putenv('TADABBUR_AUDIT_SALT=migration-smoke-salt');

$dbPath = $dir . DIRECTORY_SEPARATOR . 'academy.sqlite';
$legacy = new PDO('sqlite:' . $dbPath);
$legacy->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$legacy->exec('PRAGMA foreign_keys = ON');
$legacy->exec(<<<'SQL'
CREATE TABLE academies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  brand_color TEXT NOT NULL DEFAULT '#065F46',
  logo_url TEXT,
  room_slug TEXT NOT NULL UNIQUE,
  principal_user_id INTEGER,
  created_at TEXT NOT NULL
);
INSERT INTO academies(id,name,code,status,room_slug,created_at)
VALUES(1,'Legacy Test Academy','LEGACY-TEST','approved','legacy-room','2026-01-01T00:00:00Z');
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER REFERENCES academies(id) ON DELETE RESTRICT,
  email TEXT UNIQUE,
  phone TEXT,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('student','ustad','principal','vartex_admin')),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  approved_at TEXT,
  approved_by INTEGER REFERENCES users(id),
  last_login TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1)),
  CHECK((role = 'vartex_admin' AND email IS NOT NULL) OR (role <> 'vartex_admin' AND (email IS NOT NULL OR phone IS NOT NULL)))
);
INSERT INTO users(id,academy_id,email,display_name,password_hash,role,status,created_at,must_change_password)
VALUES(7,1,'legacy@student.test','Legacy Student','not-a-real-hash','student','approved','2026-01-01T00:00:00Z',1);
CREATE TABLE student_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  roll TEXT,
  level TEXT CHECK(level IS NULL OR level IN ('primary','mid','pro')),
  status TEXT NOT NULL DEFAULT 'pending',
  ustad_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  guardian_name TEXT,
  guardian_phone TEXT,
  admitted_at TEXT,
  released_at TEXT
);
INSERT INTO student_profiles(user_id,roll,status) VALUES(7,'LEGACY-007','active');
SQL);
$legacy = null;

require $root . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'lib.php';
$db = api_db();

$existing = $db->query('SELECT id,must_change_password FROM users WHERE id=7')->fetch(PDO::FETCH_ASSOC);
if (!$existing || (int)$existing['must_change_password'] !== 1) {
    throw new RuntimeException('Migration did not preserve the existing forced-password-change flag.');
}
$profile = $db->query("SELECT roll FROM student_profiles WHERE user_id=7")->fetchColumn();
if ($profile !== 'LEGACY-007') {
    throw new RuntimeException('Migration did not preserve the existing Student profile and user foreign key.');
}

$insert = $db->prepare('INSERT INTO users(academy_id,email,phone,display_name,password_hash,role,status,created_at) VALUES(1,?,NULL,?,?,?,\'pending\',?)');
$insert->execute(['shared@family.test','Sibling One','hash-one','student','2026-01-02T00:00:00Z']);
$insert->execute(['shared@family.test','Sibling Two','hash-two','student','2026-01-02T00:00:00Z']);

$staffRejected = false;
try {
    $insert->execute(['shared@family.test','Staff Collision','hash-three','ustad','2026-01-02T00:00:00Z']);
} catch (PDOException $e) {
    $staffRejected = str_contains($e->getMessage(), 'EMAIL_ALREADY_IN_USE') || str_contains($e->getMessage(), 'UNIQUE constraint failed');
}
if (!$staffRejected) {
    throw new RuntimeException('Migration did not preserve uniqueness between Student and staff email identities.');
}

$foreignKeyErrors = $db->query('PRAGMA foreign_key_check')->fetchAll(PDO::FETCH_ASSOC);
if ($foreignKeyErrors) {
    throw new RuntimeException('Migration left foreign-key errors: ' . json_encode($foreignKeyErrors));
}

echo "PASS: legacy users migration preserves IDs, Student profile FKs and must_change_password; allows shared Student email; blocks staff email collisions.\n";
$db = null;
@unlink($dbPath);
@rmdir($dir);
