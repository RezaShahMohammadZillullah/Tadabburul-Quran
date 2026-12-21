<?php
declare(strict_types=1);

/**
 * Load server-only configuration from the account's private directory.
 * Expected location: <account-home>/tadabbur-enterprise-private/config.php
 * The file must return an array of environment variable names and values.
 */
(function (): void {
    // Deployed layout: <account-home>/public_html/<app-root>/api/lib.php.
    // Staging uses its own config below the same private parent directory.
    $projectRoot = dirname(__DIR__);
    $isStaging = basename($projectRoot) === 'academy-update';
    // Live is two levels below account home; staging adds the academy-update level.
    // Live: /home/<account>/public_html/academy
    // Staging: /home/<account>/public_html/academy/academy-update
    $accountHome = dirname($projectRoot, $isStaging ? 3 : 2);
    $privateRoot = $accountHome
        . DIRECTORY_SEPARATOR . 'tadabbur-enterprise-private';
    $privateConfig = $privateRoot
        . ($isStaging ? DIRECTORY_SEPARATOR . 'academy-update' : '')
        . DIRECTORY_SEPARATOR . 'config.php';

    if (!is_file($privateConfig) || !is_readable($privateConfig)) {
        if ($isStaging) {
            // Fail closed: never inherit the Live API enable flag or database path.
            putenv('TADABBUR_ENTERPRISE_ENABLED=0');
            $_ENV['TADABBUR_ENTERPRISE_ENABLED'] = '0';
            $_SERVER['TADABBUR_ENTERPRISE_ENABLED'] = '0';
        }
        return;
    }

    $settings = require $privateConfig;
    if (!is_array($settings)) {
        error_log('Tadabbur API: private config.php must return an array.');
        if ($isStaging) {
            putenv('TADABBUR_ENTERPRISE_ENABLED=0');
            $_ENV['TADABBUR_ENTERPRISE_ENABLED'] = '0';
            $_SERVER['TADABBUR_ENTERPRISE_ENABLED'] = '0';
        }
        return;
    }

    if ($isStaging) {
        // Staging always gets isolated storage, even if the host defines Live env vars.
        // It also requires an explicit enable flag in its own private config.
        if (($settings['TADABBUR_ENTERPRISE_ENABLED'] ?? '') !== '1') {
            putenv('TADABBUR_ENTERPRISE_ENABLED=0');
            $_ENV['TADABBUR_ENTERPRISE_ENABLED'] = '0';
            $_SERVER['TADABBUR_ENTERPRISE_ENABLED'] = '0';
        }
        $settings['TADABBUR_DATA_DIR'] = $privateRoot . DIRECTORY_SEPARATOR . 'academy-update' . DIRECTORY_SEPARATOR . 'data';
        $settings['TADABBUR_AUDIO_DIR'] = $privateRoot . DIRECTORY_SEPARATOR . 'academy-update' . DIRECTORY_SEPARATOR . 'audio';
    }

    $allowed = [
        'TADABBUR_ENTERPRISE_ENABLED',
        'TADABBUR_DATA_DIR',
        'TADABBUR_AUDIO_DIR',
        'TADABBUR_ADMIN_BOOTSTRAP_KEY',
        'TADABBUR_AUDIT_SALT',
        'TADABBUR_ENCRYPTION_KEY',
        'GOOGLE_DRIVE_CLIENT_ID',
        'GOOGLE_DRIVE_CLIENT_SECRET',
        'GOOGLE_DRIVE_REDIRECT_URI',
        'JITSI_DOMAIN',
        'JITSI_APP_ID',
        'JITSI_APP_SECRET',
        'JITSI_WEBHOOK_SECRET',
        'VAPID_PUBLIC_KEY',
        'VAPID_PRIVATE_KEY',
        'VAPID_SUBJECT',
        'ACADEMY_DB_DRIVER',
        'ACADEMY_DB_HOST',
        'ACADEMY_DB_PORT',
        'ACADEMY_DB_NAME',
        'ACADEMY_DB_USER',
        'ACADEMY_DB_PASS',
        'ACADEMY_DB_SOCKET',
        'ACADEMY_SEED_NAME',
        'ACADEMY_SEED_CODE',
    ];

    foreach ($allowed as $name) {
        if (!array_key_exists($name, $settings) || !is_string($settings[$name])) {
            continue;
        }
        if ($isStaging || getenv($name) === false) {
            putenv($name . '=' . $settings[$name]);
            $_ENV[$name] = $settings[$name];
            $_SERVER[$name] = $settings[$name];
        }
    }
})();


/**
 * Tadabburul Quran Enterprise API helpers.
 * No credentials, roles, or tenant identifiers are trusted from browser storage.
 */

require_once __DIR__ . '/db.php';

function api_now(): string {
    return gmdate('Y-m-d\TH:i:s\Z');
}


function api_send_push_to_user(PDO $db, int $academyId, int $userId, array $payload): void {
    $autoload = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'vendor' . DIRECTORY_SEPARATOR . 'autoload.php';
    $publicKey = getenv('VAPID_PUBLIC_KEY') ?: '';
    $privateKey = getenv('VAPID_PRIVATE_KEY') ?: '';
    $subject = getenv('VAPID_SUBJECT') ?: '';
    if (!is_file($autoload) || $publicKey === '' || $privateKey === '' || $subject === '') {
        return;
    }
    require_once $autoload;
    if (!class_exists(\Minishlink\WebPush\WebPush::class)) {
        error_log('Tadabbur Web Push dependency is unavailable.');
        return;
    }
    $stmt = $db->prepare('SELECT id,endpoint,p256dh,auth_secret FROM academy_push_subscriptions WHERE academy_id=? AND user_id=?');
    $stmt->execute([$academyId,$userId]);
    $subscriptions = $stmt->fetchAll();
    if (!$subscriptions) return;
    try {
        $webPush = new \Minishlink\WebPush\WebPush([
            'VAPID' => ['subject'=>$subject,'publicKey'=>$publicKey,'privateKey'=>$privateKey],
        ]);
        $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        foreach ($subscriptions as $row) {
            $subscription = \Minishlink\WebPush\Subscription::create([
                'endpoint'=>$row['endpoint'],
                'publicKey'=>$row['p256dh'],
                'authToken'=>$row['auth_secret'],
            ]);
            $webPush->queueNotification($subscription, $json, ['TTL'=>3600]);
        }
        foreach ($webPush->flush() as $report) {
            if ($report->isSubscriptionExpired()) {
                $endpoint = $report->getEndpoint();
                $db->prepare('DELETE FROM academy_push_subscriptions WHERE endpoint=? AND academy_id=?')->execute([$endpoint,$academyId]);
            } elseif (!$report->isSuccess()) {
                error_log('Tadabbur Web Push delivery failed: ' . $report->getReason());
            }
        }
    } catch (Throwable $e) {
        error_log('Tadabbur Web Push error: ' . $e->getMessage());
    }
}

/**
 * Parse a UTF-8 CSV or first-sheet XLSX roster into header/value rows.
 * Upload size and expanded ZIP size are bounded to reduce memory/zip-bomb risk.
 */
function api_parse_roster_upload(array $file): array {
    if (!isset($file['error'], $file['tmp_name'], $file['name']) || (int)$file['error'] !== UPLOAD_ERR_OK) {
        throw new InvalidArgumentException('ROSTER_FILE_UPLOAD_FAILED');
    }
    $tmp = (string)$file['tmp_name'];
    $size = is_file($tmp) ? (int)filesize($tmp) : 0;
    if ($size <= 0 || $size > 5 * 1024 * 1024) throw new InvalidArgumentException('ROSTER_FILE_SIZE_INVALID');
    $extension = strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION));
    $matrix = [];

    if ($extension === 'csv') {
        $handle = fopen($tmp, 'rb');
        if ($handle === false) throw new InvalidArgumentException('ROSTER_CSV_UNREADABLE');
        try {
            while (($row = fgetcsv($handle)) !== false) {
                $matrix[] = array_map(static fn($value): string => trim((string)($value ?? '')), $row);
                if (count($matrix) > 101) throw new InvalidArgumentException('ROSTER_ROW_LIMIT_EXCEEDED');
            }
        } finally {
            fclose($handle);
        }
    } elseif ($extension === 'xlsx') {
        if (!class_exists(ZipArchive::class) || !class_exists(DOMDocument::class)) {
            throw new RuntimeException('XLSX_IMPORT_UNAVAILABLE');
        }
        $zip = new ZipArchive();
        if ($zip->open($tmp) !== true) throw new InvalidArgumentException('ROSTER_XLSX_INVALID');
        try {
            $expandedBytes = 0;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                $expandedBytes += (int)($stat['size'] ?? 0);
                if ($expandedBytes > 15 * 1024 * 1024) throw new InvalidArgumentException('ROSTER_XLSX_EXPANDED_SIZE_INVALID');
            }

            $sheetPath = '';
            $workbookXml = $zip->getFromName('xl/workbook.xml');
            $relationshipsXml = $zip->getFromName('xl/_rels/workbook.xml.rels');
            if ($workbookXml !== false && $relationshipsXml !== false) {
                $workbookDom = new DOMDocument();
                if ($workbookDom->loadXML($workbookXml, LIBXML_NONET | LIBXML_NOBLANKS)) {
                    $workbookXpath = new DOMXPath($workbookDom);
                    $workbookXpath->registerNamespace('x', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
                    $firstSheet = $workbookXpath->query('//x:sheets/x:sheet')->item(0);
                    $relationshipId = $firstSheet instanceof DOMElement
                        ? $firstSheet->getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
                        : '';
                    if ($relationshipId !== '') {
                        $relationshipsDom = new DOMDocument();
                        if ($relationshipsDom->loadXML($relationshipsXml, LIBXML_NONET | LIBXML_NOBLANKS)) {
                            foreach ($relationshipsDom->getElementsByTagName('Relationship') as $relationship) {
                                if ($relationship instanceof DOMElement && $relationship->getAttribute('Id') === $relationshipId) {
                                    $target = ltrim($relationship->getAttribute('Target'), '/');
                                    if ($target !== '' && !str_contains($target, '..')) {
                                        $sheetPath = str_starts_with($target, 'xl/') ? $target : 'xl/' . $target;
                                    }
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            if ($sheetPath === '') {
                for ($i = 0; $i < $zip->numFiles; $i++) {
                    $name = (string)$zip->getNameIndex($i);
                    if (preg_match('#^xl/worksheets/sheet[0-9]+\.xml$#', $name)) { $sheetPath = $name; break; }
                }
            }
            if ($sheetPath === '') throw new InvalidArgumentException('ROSTER_XLSX_SHEET_NOT_FOUND');
            $sheetXml = $zip->getFromName($sheetPath);
            if ($sheetXml === false) throw new InvalidArgumentException('ROSTER_XLSX_SHEET_NOT_FOUND');

            $shared = [];
            $sharedXml = $zip->getFromName('xl/sharedStrings.xml');
            if ($sharedXml !== false) {
                $sharedDom = new DOMDocument();
                if (!$sharedDom->loadXML($sharedXml, LIBXML_NONET | LIBXML_NOBLANKS)) throw new InvalidArgumentException('ROSTER_XLSX_SHARED_STRINGS_INVALID');
                $sharedXpath = new DOMXPath($sharedDom);
                $sharedXpath->registerNamespace('x', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
                foreach ($sharedXpath->query('//x:si') as $sharedItem) {
                    $value = '';
                    foreach ($sharedXpath->query('.//x:t', $sharedItem) as $textNode) $value .= $textNode->textContent;
                    $shared[] = $value;
                }
            }

            $sheetDom = new DOMDocument();
            if (!$sheetDom->loadXML($sheetXml, LIBXML_NONET | LIBXML_NOBLANKS)) throw new InvalidArgumentException('ROSTER_XLSX_SHEET_INVALID');
            $sheetXpath = new DOMXPath($sheetDom);
            $sheetXpath->registerNamespace('x', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
            foreach ($sheetXpath->query('//x:sheetData/x:row') as $rowNode) {
                $cells = [];
                foreach ($sheetXpath->query('./x:c', $rowNode) as $cell) {
                    if (!$cell instanceof DOMElement) continue;
                    $reference = $cell->getAttribute('r');
                    if (!preg_match('/^([A-Z]+)/i', $reference, $match)) continue;
                    $columnIndex = 0;
                    foreach (str_split(strtoupper($match[1])) as $letter) $columnIndex = $columnIndex * 26 + ord($letter) - 64;
                    $columnIndex--;
                    $type = $cell->getAttribute('t');
                    $valueNode = $sheetXpath->query('./x:v', $cell)->item(0);
                    $value = $valueNode ? $valueNode->textContent : '';
                    if ($type === 's') $value = $shared[(int)$value] ?? '';
                    elseif ($type === 'inlineStr') {
                        $value = '';
                        foreach ($sheetXpath->query('./x:is//x:t', $cell) as $textNode) $value .= $textNode->textContent;
                    }
                    $cells[$columnIndex] = trim((string)$value);
                }
                if ($cells) {
                    $maxColumn = max(array_keys($cells));
                    $row = [];
                    for ($column = 0; $column <= $maxColumn; $column++) $row[] = $cells[$column] ?? '';
                    $matrix[] = $row;
                    if (count($matrix) > 101) throw new InvalidArgumentException('ROSTER_ROW_LIMIT_EXCEEDED');
                }
            }
        } finally {
            $zip->close();
        }
    } else {
        throw new InvalidArgumentException('ROSTER_FILE_TYPE_UNSUPPORTED');
    }

    while ($matrix && count(array_filter($matrix[0], static fn($value): bool => trim((string)$value) !== '')) === 0) array_shift($matrix);
    if (count($matrix) < 2) throw new InvalidArgumentException('ROSTER_FILE_HAS_NO_DATA');
    if (isset($matrix[0][0])) $matrix[0][0] = preg_replace('/^\xEF\xBB\xBF/', '', (string)$matrix[0][0]) ?? (string)$matrix[0][0];
    $headers = array_map(static fn($value): string => strtolower(trim((string)$value)), $matrix[0]);
    $rows = [];
    foreach (array_slice($matrix, 1) as $row) {
        if (count(array_filter($row, static fn($value): bool => trim((string)$value) !== '')) === 0) continue;
        $mapped = [];
        foreach ($headers as $index => $header) {
            if ($header !== '') $mapped[$header] = trim((string)($row[$index] ?? ''));
        }
        $rows[] = $mapped;
    }
    if (!$rows) throw new InvalidArgumentException('ROSTER_FILE_HAS_NO_DATA');
    return ['headers' => $headers, 'rows' => $rows];
}

function api_json_response(array $payload, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function api_error(string $code, int $status, array $extra = []): never {
    api_json_response(['ok' => false, 'error' => $code] + $extra, $status);
}

function api_data_dir(): string {
    $configured = getenv('TADABBUR_DATA_DIR');
    if ($configured !== false && trim($configured) !== '') {
        return rtrim($configured, DIRECTORY_SEPARATOR);
    }

    $projectRoot = dirname(__DIR__);
    $isStaging = basename($projectRoot) === 'academy-update';
    $accountHome = dirname($projectRoot, $isStaging ? 3 : 2);
    $privateRoot = $accountHome . DIRECTORY_SEPARATOR . 'tadabbur-enterprise-private';
    $outsideDocRoot = $privateRoot
        . ($isStaging ? DIRECTORY_SEPARATOR . 'academy-update' : '')
        . DIRECTORY_SEPARATOR . 'data';
    if (is_dir($outsideDocRoot) || @mkdir($outsideDocRoot, 0700, true)) {
        return $outsideDocRoot;
    }

    // Never fall back to a publicly reachable directory under the app root.
    $fallback = $outsideDocRoot;
    if (!is_dir($fallback)) {
        @mkdir($fallback, 0700, true);
    }
    if (is_dir($fallback)) {
        @file_put_contents($fallback . DIRECTORY_SEPARATOR . '.htaccess', "Require all denied\n");
    }
    return $fallback;
}

function api_db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    if (api_db_is_mysql()) {
        $pdo = api_mysql_connect();
        return $pdo;
    }

    $dir = api_data_dir();
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Unable to create private data directory.');
    }

    $pdo = new PDO('sqlite:' . $dir . DIRECTORY_SEPARATOR . 'academy.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA busy_timeout = 5000');
    $pdo->exec('PRAGMA journal_mode = WAL');

    $pdo->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS academies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
  brand_color TEXT NOT NULL DEFAULT '#065F46',
  logo_url TEXT,
  room_slug TEXT NOT NULL UNIQUE,
  principal_user_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER REFERENCES academies(id) ON DELETE RESTRICT,
  email TEXT,
  phone TEXT,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('student','ustad','principal','vartex_admin')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
  created_at TEXT NOT NULL,
  approved_at TEXT,
  approved_by INTEGER REFERENCES users(id),
  last_login TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1)),
  CHECK((role = 'vartex_admin' AND email IS NOT NULL) OR (role <> 'vartex_admin' AND (email IS NOT NULL OR phone IS NOT NULL)))
);
CREATE TABLE IF NOT EXISTS principal_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  designation TEXT NOT NULL DEFAULT 'Principal'
);
CREATE TABLE IF NOT EXISTS ustad_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  specialty TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','inactive'))
);
CREATE TABLE IF NOT EXISTS student_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  roll TEXT,
  level TEXT CHECK(level IS NULL OR level IN ('primary','mid','pro')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','released')),
  ustad_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  guardian_name TEXT,
  guardian_phone TEXT,
  date_of_birth TEXT,
  admitted_at TEXT,
  released_at TEXT
);
CREATE TABLE IF NOT EXISTS approval_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by INTEGER REFERENCES users(id),
  decision_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_approval_pending ON approval_requests(academy_id, status, requested_at);
CREATE TABLE IF NOT EXISTS contact_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submitted_by INTEGER NOT NULL REFERENCES users(id),
  applicant_type TEXT NOT NULL CHECK(applicant_type IN ('student','guardian','ustad')),
  applicant_name TEXT,
  requested_email TEXT,
  requested_phone TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by INTEGER REFERENCES users(id),
  decision_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_contact_change_pending ON contact_change_requests(academy_id,status,requested_at);
CREATE TABLE IF NOT EXISTS student_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ustad_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  level TEXT CHECK(level IS NULL OR level IN ('primary','mid','pro')),
  assigned_by INTEGER REFERENCES users(id),
  started_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_student_assignment_history ON student_assignments(student_user_id, started_at);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER REFERENCES academies(id) ON DELETE SET NULL,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip_hash TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_academy_time ON audit_logs(academy_id, created_at);
CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  attempted_at TEXT NOT NULL,
  succeeded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts ON auth_attempts(email, ip_hash, attempted_at);
CREATE TABLE IF NOT EXISTS audio_files (
  id TEXT PRIMARY KEY,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  uploaded_by INTEGER NOT NULL REFERENCES users(id),
  relative_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  backup_status TEXT NOT NULL DEFAULT 'not_requested'
    CHECK(backup_status IN ('not_requested','pending','verified','failed')),
  drive_file_id TEXT,
  drive_verified_at TEXT,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_audio_expiry ON audio_files(expires_at, deleted_at, backup_status);
CREATE TABLE IF NOT EXISTS academy_drive_credentials (
  academy_id INTEGER PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  refresh_token_encrypted TEXT NOT NULL,
  folder_id TEXT,
  connected_email TEXT,
  connected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS academy_live_settings (
  academy_id INTEGER PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  latitude REAL NOT NULL DEFAULT -6.2088,
  longitude REAL NOT NULL DEFAULT 106.8456,
  timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
  prayer_method INTEGER NOT NULL DEFAULT 1,
  whatsapp_group_url TEXT,
  attendance_open_minutes INTEGER NOT NULL DEFAULT 30,
  minimum_attendance_minutes INTEGER NOT NULL DEFAULT 15,
  updated_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS live_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  session_date TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK(session_type IN ('fajr','maghrib','adhoc')),
  title TEXT,
  created_by INTEGER REFERENCES users(id),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  ustad_user_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','live','completed','cancelled')),
  room_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_live_sessions_academy_date ON live_sessions(academy_id, session_date, starts_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_live_sessions_daily_preset_unique ON live_sessions(academy_id, session_date, session_type) WHERE session_type IN ('fajr','maghrib');
CREATE TABLE IF NOT EXISTS hifz_live_rooms (
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  ustad_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_live INTEGER NOT NULL DEFAULT 0 CHECK(is_live IN (0,1)),
  started_at TEXT,
  last_heartbeat TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(academy_id, ustad_user_id)
);
CREATE INDEX IF NOT EXISTS idx_hifz_live_rooms_status ON hifz_live_rooms(academy_id, is_live, last_heartbeat);
CREATE TABLE IF NOT EXISTS live_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(source IN ('jitsi','whatsapp')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected')),
  checkin_at TEXT NOT NULL,
  joined_at TEXT,
  left_at TEXT,
  duration_seconds INTEGER,
  verified_by INTEGER REFERENCES users(id),
  verified_at TEXT,
  verification_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(session_id, student_user_id)
);
CREATE INDEX IF NOT EXISTS idx_live_attendance_academy_session ON live_attendance(academy_id, session_id, status);
CREATE TABLE IF NOT EXISTS live_attendance_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attendance_id INTEGER NOT NULL REFERENCES live_attendance(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_at TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  provider_event_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS academy_prayer_cache (
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  prayer_date TEXT NOT NULL,
  fajr_at TEXT NOT NULL,
  maghrib_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY(academy_id, prayer_date)
);
CREATE TABLE IF NOT EXISTS academy_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  sender_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  recipient_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  related_type TEXT,
  related_id TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_academy_notifications_recipient ON academy_notifications(academy_id,recipient_user_id,read_at,created_at);
CREATE TABLE IF NOT EXISTS academy_push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_academy_push_user ON academy_push_subscriptions(academy_id,user_id);
CREATE TABLE IF NOT EXISTS hifz_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by INTEGER NOT NULL REFERENCES users(id),
  lesson_type TEXT NOT NULL CHECK(lesson_type IN ('new_sabaq','sabqi','amukhta')),
  surah_id INTEGER NOT NULL CHECK(surah_id BETWEEN 1 AND 114),
  from_ayah INTEGER NOT NULL CHECK(from_ayah >= 1),
  to_ayah INTEGER NOT NULL CHECK(to_ayah >= from_ayah),
  due_date TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hifz_lessons_student ON hifz_lessons(academy_id, student_user_id, status, lesson_type);
CREATE TABLE IF NOT EXISTS hifz_recitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES hifz_lessons(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  audio_id TEXT REFERENCES audio_files(id) ON DELETE SET NULL,
  transcript TEXT,
  student_note TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','reviewed','needs_revision')),
  submitted_at TEXT NOT NULL,
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TEXT,
  review_note TEXT,
  score INTEGER CHECK(score IS NULL OR score BETWEEN 0 AND 100)
);
CREATE INDEX IF NOT EXISTS idx_hifz_recitations_student ON hifz_recitations(academy_id, student_user_id, submitted_at);
CREATE TABLE IF NOT EXISTS hifz_review_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recitation_id INTEGER NOT NULL REFERENCES hifz_recitations(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK(category IN ('tajwid','makhraj','hifz','fluency','other')),
  ayah_number INTEGER,
  word_position INTEGER,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);
SQL);

    // Expand live_sessions for multiple on-demand classes while preserving IDs and child references.
    $liveSchemaStmt = $pdo->prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='live_sessions'");
    $liveSchemaStmt->execute();
    $liveSchema = (string) $liveSchemaStmt->fetchColumn();
    $liveSchemaStmt->closeCursor();
    unset($liveSchemaStmt);
    if ($liveSchema !== '' && !str_contains($liveSchema, "'adhoc'")) {
        $pdo->exec('PRAGMA foreign_keys = OFF');
        try {
            $pdo->beginTransaction();
            $pdo->exec(<<<'SQL'
CREATE TABLE live_sessions_expanded (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  session_date TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK(session_type IN ('fajr','maghrib','adhoc')),
  title TEXT,
  created_by INTEGER REFERENCES users(id),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  ustad_user_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','live','completed','cancelled')),
  room_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)
SQL);
            $oldLiveColumns = $pdo->query('PRAGMA table_info(live_sessions)')->fetchAll(PDO::FETCH_COLUMN, 1);
            $titleExpr = in_array('title', $oldLiveColumns, true) ? 'title' : 'NULL';
            $createdByExpr = in_array('created_by', $oldLiveColumns, true) ? 'created_by' : 'NULL';
            $pdo->exec('INSERT INTO live_sessions_expanded(id,academy_id,session_date,session_type,title,created_by,starts_at,ends_at,ustad_user_id,status,room_name,created_at,updated_at)
                SELECT id,academy_id,session_date,session_type,' . $titleExpr . ',' . $createdByExpr . ',starts_at,ends_at,ustad_user_id,status,room_name,created_at,updated_at FROM live_sessions');
            $pdo->exec('DROP TABLE live_sessions');
            $pdo->exec('ALTER TABLE live_sessions_expanded RENAME TO live_sessions');
            $pdo->exec('CREATE INDEX IF NOT EXISTS idx_live_sessions_academy_date ON live_sessions(academy_id,session_date,starts_at)');
            $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_live_sessions_daily_preset_unique ON live_sessions(academy_id,session_date,session_type) WHERE session_type IN ('fajr','maghrib')");
            $pdo->commit();
        } catch (Throwable $liveMigrationError) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            $pdo->exec('PRAGMA foreign_keys = ON');
            throw $liveMigrationError;
        }
        $pdo->exec('PRAGMA foreign_keys = ON');
    } else {
        $liveColumns = $pdo->query('PRAGMA table_info(live_sessions)')->fetchAll(PDO::FETCH_COLUMN, 1);
        if (!in_array('title', $liveColumns, true)) $pdo->exec('ALTER TABLE live_sessions ADD COLUMN title TEXT');
        if (!in_array('created_by', $liveColumns, true)) $pdo->exec('ALTER TABLE live_sessions ADD COLUMN created_by INTEGER REFERENCES users(id)');
        $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_live_sessions_daily_preset_unique ON live_sessions(academy_id,session_date,session_type) WHERE session_type IN ('fajr','maghrib')");
    }

    // Additive, idempotent Student date-of-birth migration; existing records remain NULL until entered by Principal.
    $studentProfileColumns = $pdo->query('PRAGMA table_info(student_profiles)')->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('date_of_birth', $studentProfileColumns, true)) {
        $pdo->exec('ALTER TABLE student_profiles ADD COLUMN date_of_birth TEXT');
    }

    // Additive unified curriculum fields; all existing lessons remain Hifz.
    $hifzLessonColumns = $pdo->query('PRAGMA table_info(hifz_lessons)')->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('subject', $hifzLessonColumns, true)) $pdo->exec("ALTER TABLE hifz_lessons ADD COLUMN subject TEXT NOT NULL DEFAULT 'hifz'");
    if (!in_array('qaida_lesson_number', $hifzLessonColumns, true)) $pdo->exec('ALTER TABLE hifz_lessons ADD COLUMN qaida_lesson_number INTEGER');
    $pdo->exec("CREATE INDEX IF NOT EXISTS idx_hifz_lessons_subject ON hifz_lessons(academy_id,subject,student_user_id,status)");

    // Safe, idempotent migration: add persistent Ustad audio-listened timestamp without replacing data.
    $recitationColumns = $pdo->query('PRAGMA table_info(hifz_recitations)')->fetchAll();
    $hasListenedAt = false;
    foreach ($recitationColumns as $column) {
        if (($column['name'] ?? '') === 'listened_at') { $hasListenedAt = true; break; }
    }
    if (!$hasListenedAt) {
        $pdo->exec('ALTER TABLE hifz_recitations ADD COLUMN listened_at TEXT');
    }

    // Safe, idempotent migration: allow shared Student contacts while keeping staff contacts unique.
    // Student login always requires Student ID + contact, so duplicate Student emails are unambiguous.
    // Preserve every user ID, foreign key and existing forced-password-change flag.
    $userColumns = $pdo->query('PRAGMA table_info(users)')->fetchAll();
    $userColumnNames = array_map(static fn(array $column): string => (string) $column['name'], $userColumns);
    $emailColumn = null;
    foreach ($userColumns as $column) {
        if (($column['name'] ?? '') === 'email') { $emailColumn = $column; break; }
    }
    $emailHasUniqueConstraint = false;
    $phoneHasUniqueConstraint = false;
    foreach ($pdo->query('PRAGMA index_list(users)')->fetchAll() as $index) {
        if ((int) ($index['unique'] ?? 0) !== 1 || (int) ($index['partial'] ?? 0) === 1) continue;
        $indexName = str_replace('"', '""', (string) $index['name']);
        $indexedColumns = $pdo->query('PRAGMA index_info("' . $indexName . '")')->fetchAll(PDO::FETCH_COLUMN, 2);
        if ($indexedColumns === ['email']) $emailHasUniqueConstraint = true;
        if ($indexedColumns === ['phone']) $phoneHasUniqueConstraint = true;
    }
    if (($emailColumn && (int) $emailColumn['notnull'] === 1) || $emailHasUniqueConstraint || $phoneHasUniqueConstraint) {
        $pdo->exec('PRAGMA foreign_keys = OFF');
        try {
            $pdo->beginTransaction();
            // Existing student-profile triggers reference users. Drop them transactionally before
            // rebuilding users; the transaction restores them automatically if migration rolls back.
            $pdo->exec('DROP TRIGGER IF EXISTS trg_student_roll_unique_insert');
            $pdo->exec('DROP TRIGGER IF EXISTS trg_student_roll_unique_update');
            $pdo->exec(<<<'SQL'
CREATE TABLE users_email_optional (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER REFERENCES academies(id) ON DELETE RESTRICT,
  email TEXT,
  phone TEXT,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('student','ustad','principal','vartex_admin')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
  created_at TEXT NOT NULL,
  approved_at TEXT,
  approved_by INTEGER REFERENCES users(id),
  last_login TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1)),
  CHECK((role = 'vartex_admin' AND email IS NOT NULL) OR (role <> 'vartex_admin' AND (email IS NOT NULL OR phone IS NOT NULL)))
)
SQL);
            $mustChangeExpression = in_array('must_change_password', $userColumnNames, true) ? 'must_change_password' : '0';
            $pdo->exec('INSERT INTO users_email_optional(id,academy_id,email,phone,display_name,password_hash,role,status,created_at,approved_at,approved_by,last_login,must_change_password)
                SELECT id,academy_id,email,phone,display_name,password_hash,role,status,created_at,approved_at,approved_by,last_login,' . $mustChangeExpression . ' FROM users');
            $pdo->exec('DROP TABLE users');
            $pdo->exec('ALTER TABLE users_email_optional RENAME TO users');
            $pdo->commit();
        } catch (Throwable $migrationError) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            $pdo->exec('PRAGMA foreign_keys = ON');
            throw $migrationError;
        }
        $pdo->exec('PRAGMA foreign_keys = ON');
    }

    // Only staff contact numbers and staff email addresses must be unique.
    // Student accounts may share a parent's mobile number or email address.
    $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_non_student_phone_unique
        ON users(phone) WHERE role <> 'student' AND phone IS NOT NULL");
    $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_non_student_email_unique
        ON users(email) WHERE role <> 'student' AND email IS NOT NULL");
    $pdo->exec(<<<'SQL'
CREATE TRIGGER IF NOT EXISTS trg_users_email_role_unique_insert
BEFORE INSERT ON users
WHEN NEW.email IS NOT NULL AND EXISTS (
    SELECT 1 FROM users existing_user
    WHERE lower(existing_user.email) = lower(NEW.email)
      AND (NEW.role <> 'student' OR existing_user.role <> 'student')
)
BEGIN
    SELECT RAISE(ABORT, 'EMAIL_ALREADY_IN_USE');
END;
CREATE TRIGGER IF NOT EXISTS trg_users_email_role_unique_update
BEFORE UPDATE OF email, role ON users
WHEN NEW.email IS NOT NULL AND EXISTS (
    SELECT 1 FROM users existing_user
    WHERE existing_user.id <> NEW.id
      AND lower(existing_user.email) = lower(NEW.email)
      AND (NEW.role <> 'student' OR existing_user.role <> 'student')
)
BEGIN
    SELECT RAISE(ABORT, 'EMAIL_ALREADY_IN_USE');
END;
SQL);

    // Create roll uniqueness triggers only after the users-table rebuild is complete.
    // Otherwise SQLite rejects the temporary period when the old users table is dropped.
    $pdo->exec(<<<'SQL'
CREATE TRIGGER IF NOT EXISTS trg_student_roll_unique_insert
BEFORE INSERT ON student_profiles
WHEN NEW.roll IS NOT NULL AND EXISTS (
    SELECT 1 FROM student_profiles sp
    JOIN users existing_user ON existing_user.id = sp.user_id
    JOIN users new_user ON new_user.id = NEW.user_id
    WHERE existing_user.academy_id = new_user.academy_id AND sp.roll = NEW.roll
)
BEGIN
    SELECT RAISE(ABORT, 'DUPLICATE_STUDENT_ID');
END;
CREATE TRIGGER IF NOT EXISTS trg_student_roll_unique_update
BEFORE UPDATE OF roll ON student_profiles
WHEN NEW.roll IS NOT NULL AND EXISTS (
    SELECT 1 FROM student_profiles sp
    JOIN users existing_user ON existing_user.id = sp.user_id
    JOIN users new_user ON new_user.id = NEW.user_id
    WHERE existing_user.academy_id = new_user.academy_id
      AND sp.roll = NEW.roll AND sp.user_id <> NEW.user_id
)
BEGIN
    SELECT RAISE(ABORT, 'DUPLICATE_STUDENT_ID');
END;
SQL);

    // Hifz room presence: additive, tenant-scoped attendance without altering legacy live_attendance.
    $pdo->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS hifz_live_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  ustad_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  left_at TEXT,
  duration_seconds INTEGER,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected')),
  verified_by INTEGER REFERENCES users(id),
  verified_at TEXT,
  verification_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hifz_live_attendance_academy_joined
  ON hifz_live_attendance(academy_id, joined_at DESC);
CREATE INDEX IF NOT EXISTS idx_hifz_live_attendance_ustad
  ON hifz_live_attendance(academy_id, ustad_user_id, joined_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hifz_live_attendance_one_open
  ON hifz_live_attendance(academy_id, ustad_user_id, student_user_id) WHERE left_at IS NULL;
SQL);

    // Official student certificates. Records are additive and never alter enrollment status.
    $pdo->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS academy_certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  certificate_no TEXT NOT NULL,
  certificate_type TEXT NOT NULL CHECK(certificate_type IN ('transfer','studentship','completion')),
  issue_date TEXT NOT NULL,
  effective_date TEXT,
  course_title TEXT,
  reason TEXT,
  remarks TEXT,
  status TEXT NOT NULL DEFAULT 'issued' CHECK(status IN ('issued','revoked')),
  issued_by INTEGER NOT NULL REFERENCES users(id),
  revoked_by INTEGER REFERENCES users(id),
  revoked_at TEXT,
  revoke_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(academy_id, certificate_no)
);
CREATE INDEX IF NOT EXISTS idx_academy_certificates_student
  ON academy_certificates(academy_id, student_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_academy_certificates_type
  ON academy_certificates(academy_id, certificate_type, created_at DESC);
SQL);

    // Additive migrations for existing cPanel SQLite databases.
    $audioColumns = $pdo->query('PRAGMA table_info(audio_files)')->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('purpose', $audioColumns, true)) {
        $pdo->exec("ALTER TABLE audio_files ADD COLUMN purpose TEXT NOT NULL DEFAULT 'recitation'");
    }
    if (!in_array('session_id', $audioColumns, true)) {
        $pdo->exec('ALTER TABLE audio_files ADD COLUMN session_id INTEGER REFERENCES live_sessions(id) ON DELETE SET NULL');
    }

    $attendanceEventColumns = $pdo->query('PRAGMA table_info(live_attendance_events)')->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('provider_event_id', $attendanceEventColumns, true)) {
        $pdo->exec('ALTER TABLE live_attendance_events ADD COLUMN provider_event_id TEXT');
        $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_live_event_provider_id ON live_attendance_events(provider_event_id)');
    }

    // Hifz practice telemetry: additively preserve masking and peek behaviour per recitation.
    // Existing recitations remain valid and receive safe defaults.
    $recitationColumns = $pdo->query('PRAGMA table_info(hifz_recitations)')->fetchAll(PDO::FETCH_COLUMN, 1);
    $recitationAdditions = [
        'peek_count' => 'INTEGER NOT NULL DEFAULT 0',
        'hidden_mushaf_used' => 'INTEGER NOT NULL DEFAULT 0',
        'hide_percent_used' => 'INTEGER NOT NULL DEFAULT 0',
        'duration_sec' => 'INTEGER NOT NULL DEFAULT 0',
        'file_size_kb' => 'INTEGER NOT NULL DEFAULT 0',
        'audio_source_type' => "TEXT NOT NULL DEFAULT 'recorded'",
    ];
    foreach ($recitationAdditions as $column => $definition) {
        if (!in_array($column, $recitationColumns, true)) {
            $pdo->exec('ALTER TABLE hifz_recitations ADD COLUMN ' . $column . ' ' . $definition);
        }
    }

    // Preserve all existing accounts while adding the forced password-change flag.
    $userColumns = $pdo->query('PRAGMA table_info(users)')->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array('must_change_password', $userColumns, true)) {
        $pdo->exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0');
    }

    $seed = $pdo->prepare(
        'INSERT OR IGNORE INTO academies(name, code, status, room_slug, created_at) VALUES(?,?,?,?,?)'
    );
    $seed->execute([
        'MDOHS Madrasa',
        'MDOHS-2026',
        'pending',
        bin2hex(random_bytes(24)),
        api_now(),
    ]);

    return $pdo;
}

function api_live_create_daily_sessions(PDO $db, int $academyId, string $date): void {
    $settingsStmt = $db->prepare('SELECT * FROM academy_live_settings WHERE academy_id = ?');
    $settingsStmt->execute([$academyId]);
    $settings = $settingsStmt->fetch();
    if (!$settings) {
        $db->prepare('INSERT OR IGNORE INTO academy_live_settings(academy_id,latitude,longitude,timezone,prayer_method,updated_at) VALUES(?,?,?,?,?,?)')
            ->execute([$academyId, 23.8103, 90.4125, 'Asia/Dhaka', 1, api_now()]);
        $settingsStmt->execute([$academyId]);
        $settings = $settingsStmt->fetch();
    }
    $cache = $db->prepare('SELECT fajr_at, maghrib_at FROM academy_prayer_cache WHERE academy_id = ? AND prayer_date = ?');
    $cache->execute([$academyId, $date]);
    $times = $cache->fetch();
    if (!$times) {
        if (!function_exists('curl_init')) throw new RuntimeException('Prayer-time service requires PHP cURL.');
        $tz = new DateTimeZone((string) $settings['timezone']);
        $dateObj = new DateTimeImmutable($date . ' 12:00:00', $tz);
        $query = http_build_query(['latitude'=>(float)$settings['latitude'],'longitude'=>(float)$settings['longitude'],'method'=>(int)$settings['prayer_method'],'timezonestring'=>(string)$settings['timezone']]);
        $url = 'https://api.aladhan.com/v1/timings/' . rawurlencode($dateObj->format('d-m-Y')) . '?' . $query;
        $ch = curl_init($url);
        curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>10,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_HTTPHEADER=>['Accept: application/json']]);
        $raw = curl_exec($ch); $status = (int)curl_getinfo($ch,CURLINFO_HTTP_CODE); curl_close($ch);
        $payload = is_string($raw) ? json_decode($raw,true) : null;
        $fajr = $payload['data']['timings']['Fajr'] ?? null; $maghrib = $payload['data']['timings']['Maghrib'] ?? null;
        if ($status!==200 || !is_string($fajr) || !is_string($maghrib)) throw new RuntimeException('Unable to retrieve prayer times for '.$date.'.');
        $fajr=trim(explode(' ',$fajr)[0]); $maghrib=trim(explode(' ',$maghrib)[0]);
        foreach([$fajr,$maghrib] as $time) if(!preg_match('/^\d{2}:\d{2}$/',$time)) throw new RuntimeException('Invalid prayer-time response.');
        $fajrAt=(new DateTimeImmutable($date.' '.$fajr.':00',$tz))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
        $maghribAt=(new DateTimeImmutable($date.' '.$maghrib.':00',$tz))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
        $db->prepare('INSERT OR REPLACE INTO academy_prayer_cache(academy_id,prayer_date,fajr_at,maghrib_at,fetched_at) VALUES(?,?,?,?,?)')->execute([$academyId,$date,$fajrAt,$maghribAt,api_now()]);
        $times=['fajr_at'=>$fajrAt,'maghrib_at'=>$maghribAt];
    }
    $defaultUstad=$db->prepare("SELECT id FROM users WHERE academy_id=? AND role='ustad' AND status='approved' ORDER BY id LIMIT 1");
    $defaultUstad->execute([$academyId]); $ustadId=$defaultUstad->fetchColumn();
    $academyStmt=$db->prepare('SELECT room_slug FROM academies WHERE id=?'); $academyStmt->execute([$academyId]); $roomSlug=(string)$academyStmt->fetchColumn();
    foreach([['fajr',$times['fajr_at'],90],['maghrib',$times['maghrib_at'],45]] as [$type,$prayerAt,$offset]){
        $start=(new DateTimeImmutable((string)$prayerAt,new DateTimeZone('UTC')))->modify('+'.$offset.' minutes');
        $end=$start->modify('+60 minutes');
        $room='Tadabbur-'.$roomSlug.'-'.$type.'-'.str_replace('-','',$date);
        $db->prepare("INSERT OR IGNORE INTO live_sessions(academy_id,session_date,session_type,starts_at,ends_at,ustad_user_id,status,room_name,created_at,updated_at) VALUES(?,?,?,?,?,?,'scheduled',?,?,?)")
          ->execute([$academyId,$date,$type,$start->format('Y-m-d\TH:i:s\Z'),$end->format('Y-m-d\TH:i:s\Z'),$ustadId?:null,$room,api_now(),api_now()]);
    }
}

function api_request_json(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        api_error('INVALID_JSON', 400);
    }
    return $decoded;
}

function api_csrf_token(): string {
    if (session_status() !== PHP_SESSION_ACTIVE) {
        return '';
    }
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return (string) $_SESSION['csrf_token'];
}

function api_require_csrf(): void {
    $provided = (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $expected = (string) ($_SESSION['csrf_token'] ?? '');
    if ($provided === '' || $expected === '' || !hash_equals($expected, $provided)) {
        api_error('CSRF_VALIDATION_FAILED', 419);
    }
}

function api_ip_hash(): string {
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $salt = getenv('TADABBUR_AUDIT_SALT') ?: 'configure-a-private-audit-salt';
    return hash_hmac('sha256', $ip, $salt);
}

function api_audit(
    PDO $db,
    ?int $academyId,
    ?int $actorId,
    string $action,
    string $entityType,
    ?string $entityId = null,
    array $metadata = []
): void {
    $stmt = $db->prepare(
        'INSERT INTO audit_logs(academy_id, actor_user_id, action, entity_type, entity_id, metadata_json, ip_hash, created_at)
         VALUES(?,?,?,?,?,?,?,?)'
    );
    $stmt->execute([
        $academyId,
        $actorId,
        $action,
        $entityType,
        $entityId,
        json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        api_ip_hash(),
        api_now(),
    ]);
}

function api_text_length(string $value): int {
    if (function_exists('mb_strlen')) {
        return mb_strlen($value, 'UTF-8');
    }
    $count = preg_match_all('/./us', $value, $matches);
    return $count === false ? strlen($value) : $count;
}

function api_public_user(array $user): array {
    unset($user['password_hash']);
    return $user;
}

function api_current_user(PDO $db, bool $allowPasswordChangeFlow = false): array {
    $userId = (int) ($_SESSION['user_id'] ?? 0);
    if ($userId <= 0) {
        api_error('AUTHENTICATION_REQUIRED', 401);
    }

    $stmt = $db->prepare(
        'SELECT u.*, a.name AS academy_name, a.code AS academy_code, a.status AS academy_status,
                a.brand_color AS academy_brand_color, a.logo_url AS academy_logo_url
         FROM users u LEFT JOIN academies a ON a.id = u.academy_id WHERE u.id = ?'
    );
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    if (!$user || $user['status'] !== 'approved') {
        $_SESSION = [];
        session_destroy();
        api_error('ACCOUNT_NOT_APPROVED', 403);
    }
    if (!empty($user['must_change_password']) && !$allowPasswordChangeFlow) {
        api_error('PASSWORD_CHANGE_REQUIRED', 403);
    }
    if ($user['role'] !== 'vartex_admin') {
        $requestedAcademyCode = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
        $accountAcademyCode = strtoupper((string) ($user['academy_code'] ?? ''));
        if ($requestedAcademyCode !== '' &&
            ($accountAcademyCode === '' || !hash_equals($accountAcademyCode, $requestedAcademyCode))) {
            api_error('ACADEMY_CONTEXT_MISMATCH', 403);
        }
    }
    if ($user['role'] !== 'vartex_admin' && $user['academy_status'] !== 'approved') {
        api_error('ACADEMY_NOT_APPROVED', 403);
    }
    if ($user['role'] === 'student') {
        $profile = $db->prepare(
            'SELECT sp.status, sp.ustad_user_id, assigned.status AS ustad_account_status, up.status AS ustad_profile_status
             FROM student_profiles sp
             LEFT JOIN users assigned ON assigned.id = sp.ustad_user_id AND assigned.academy_id = ?
             LEFT JOIN ustad_profiles up ON up.user_id = assigned.id
             WHERE sp.user_id = ?'
        );
        $profile->execute([(int) $user['academy_id'], $userId]);
        $studentProfile = $profile->fetch(PDO::FETCH_ASSOC);
        if (!$studentProfile || $studentProfile['status'] !== 'active') {
            api_error('STUDENT_ACCESS_INACTIVE', 403);
        }
        if (empty($studentProfile['ustad_user_id'])) {
            api_error('STUDENT_USTAD_UNASSIGNED', 403);
        }
        if ($studentProfile['ustad_account_status'] !== 'approved' || $studentProfile['ustad_profile_status'] !== 'active') {
            api_error('STUDENT_USTAD_UNAVAILABLE', 403);
        }
    }
    if ($user['role'] === 'ustad') {
        $profile = $db->prepare('SELECT status FROM ustad_profiles WHERE user_id = ?');
        $profile->execute([$userId]);
        if ($profile->fetchColumn() !== 'active') {
            api_error('USTAD_ACCESS_INACTIVE', 403);
        }
    }
    return $user;
}

function api_require_role(array $user, array $roles): void {
    if (!in_array($user['role'], $roles, true)) {
        api_error('FORBIDDEN', 403);
    }
}

function api_slug(string $value): string {
    $value = strtolower(trim($value));
    $value = preg_replace('/[^a-z0-9]+/', '-', $value) ?? '';
    return trim($value, '-') ?: 'academy';
}

function api_normalize_phone(?string $phone): ?string {
    if ($phone === null || trim($phone) === '') {
        return null;
    }
    $normalized = preg_replace('/[^0-9+]/', '', trim($phone)) ?? '';
    if (!preg_match('/^\+?[0-9]{7,15}$/', $normalized)) {
        api_error('INVALID_PHONE', 422);
    }
    return $normalized;
}

function api_rate_limit(PDO $db, string $email): void {
    $now = api_now();
    $cutoff = gmdate('Y-m-d\TH:i:s\Z', time() - 900);
    $ipHash = api_ip_hash();
    $db->prepare('DELETE FROM auth_attempts WHERE attempted_at < ?')->execute([$cutoff]);
    $stmt = $db->prepare(
        'SELECT COUNT(*) FROM auth_attempts WHERE email = ? AND ip_hash = ? AND attempted_at >= ?'
    );
    $stmt->execute([$email, $ipHash, $cutoff]);
    if ((int) $stmt->fetchColumn() >= 10) {
        api_error('TOO_MANY_ATTEMPTS', 429);
    }
    $db->prepare(
        'INSERT INTO auth_attempts(email, ip_hash, attempted_at, succeeded) VALUES(?,?,?,0)'
    )->execute([$email, $ipHash, $now]);
}

function api_record_login_result(PDO $db, string $email, bool $success): void {
    $stmt = $db->prepare(
        'UPDATE auth_attempts SET succeeded = ? WHERE id = (SELECT MAX(id) FROM auth_attempts WHERE email = ? AND ip_hash = ?)'
    );
    $stmt->execute([$success ? 1 : 0, $email, api_ip_hash()]);
}

function api_audio_storage_dir(): string {
    $configured = getenv('TADABBUR_AUDIO_DIR');
    $dir = ($configured !== false && trim($configured) !== '')
        ? rtrim($configured, DIRECTORY_SEPARATOR)
        : api_data_dir();

    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Unable to create private audio storage directory.');
    }
    return $dir;
}

function api_safe_audio_path(string $relativePath): string {
    if ($relativePath === '' || str_contains($relativePath, '..') || str_starts_with($relativePath, '/') || str_contains($relativePath, '\\')) {
        throw new RuntimeException('Invalid audio path.');
    }
    $root = realpath(api_audio_storage_dir());
    if ($root === false) {
        throw new RuntimeException('Private audio directory is unavailable.');
    }
    $target = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
    $parent = realpath(dirname($target));
    if ($parent !== false && !str_starts_with($parent, $root)) {
        throw new RuntimeException('Audio path escapes private storage.');
    }
    return $target;
}
