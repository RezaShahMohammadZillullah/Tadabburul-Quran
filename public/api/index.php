<?php
declare(strict_types=1);

require_once __DIR__ . '/lib.php';
require_once __DIR__ . '/drive.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');
header('Permissions-Policy: camera=(), microphone=(self), geolocation=()');

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
session_name('tadabbur_academy_session');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $https,
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function api_base64url(string $value): string {
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function api_jitsi_token(array $user, string $domain, string $room): ?string {
    $appId = getenv('JITSI_APP_ID') ?: '';
    $secret = getenv('JITSI_APP_SECRET') ?: '';
    if ($appId === '' || $secret === '') {
        return null;
    }
    $header = api_base64url(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = api_base64url(json_encode([
        'aud' => 'jitsi',
        'iss' => $appId,
        'sub' => $domain,
        'room' => $room,
        'exp' => time() + 3600,
        'context' => [
            'user' => [
                'name' => (string) $user['display_name'],
                'email' => (string) $user['email'],
                'moderator' => in_array($user['role'], ['principal', 'ustad'], true),
            ],
        ],
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    $signature = api_base64url(hash_hmac('sha256', $header . '.' . $payload, $secret, true));
    return $header . '.' . $payload . '.' . $signature;
}

function api_get_academy(PDO $db, int $academyId): array {
    $stmt = $db->prepare('SELECT id, name, code, status, brand_color, logo_url, room_slug FROM academies WHERE id = ?');
    $stmt->execute([$academyId]);
    $row = $stmt->fetch();
    if (!$row) {
        api_error('ACADEMY_NOT_FOUND', 404);
    }
    return $row;
}

function api_student_rows(PDO $db, array $user, ?int $requestedAcademyId = null): array {
    $sql = 'SELECT sp.user_id, u.display_name, u.email, u.phone, sp.roll, sp.level, sp.status,
                   sp.ustad_user_id, ustad.display_name AS ustad_name,
                   sp.guardian_name, sp.guardian_phone, sp.admitted_at, sp.released_at
            FROM student_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN users ustad ON ustad.id = sp.ustad_user_id';
    $params = [];
    if ($user['role'] === 'principal') {
        $sql .= ' WHERE u.academy_id = ?';
        $params[] = (int) $user['academy_id'];
    } elseif ($user['role'] === 'ustad') {
        $sql .= ' WHERE u.academy_id = ? AND sp.ustad_user_id = ?';
        $params[] = (int) $user['academy_id'];
        $params[] = (int) $user['id'];
    } elseif ($user['role'] === 'student') {
        $sql .= ' WHERE sp.user_id = ?';
        $params[] = (int) $user['id'];
    } elseif ($user['role'] === 'vartex_admin' && $requestedAcademyId !== null) {
        $sql .= ' WHERE u.academy_id = ?';
        $params[] = $requestedAcademyId;
    } else {
        api_error('FORBIDDEN', 403);
    }
    $sql .= ' ORDER BY CASE WHEN sp.roll IS NULL THEN 1 ELSE 0 END, sp.roll, u.display_name';
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

function api_ustad_rows(PDO $db, array $user, ?int $requestedAcademyId = null): array {
    $sql = 'SELECT u.id AS user_id, u.display_name, u.email, u.phone, up.specialty, up.status
            FROM ustad_profiles up JOIN users u ON u.id = up.user_id';
    $params = [];
    if ($user['role'] === 'principal') {
        $sql .= ' WHERE u.academy_id = ?';
        $params[] = (int) $user['academy_id'];
    } elseif ($user['role'] === 'ustad') {
        $sql .= ' WHERE u.id = ?';
        $params[] = (int) $user['id'];
    } elseif ($user['role'] === 'student') {
        $sql .= ' WHERE u.id = (SELECT ustad_user_id FROM student_profiles WHERE user_id = ?)';
        $params[] = (int) $user['id'];
    } elseif ($user['role'] === 'vartex_admin' && $requestedAcademyId !== null) {
        $sql .= ' WHERE u.academy_id = ?';
        $params[] = $requestedAcademyId;
    } else {
        api_error('FORBIDDEN', 403);
    }
    $sql .= ' ORDER BY u.display_name';
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

if (getenv('TADABBUR_ENTERPRISE_ENABLED') !== '1') {
    api_error('ENTERPRISE_API_DISABLED', 404);
}

$db = api_db();
$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$requestPath = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/api/health', PHP_URL_PATH) ?: '/api/health');
$path = preg_replace('#^/api(?:/|$)#', '', $requestPath) ?? '';
$path = trim($path, '/');
$segments = $path === '' ? [] : explode('/', $path);
$body = null;

try {
    if ($method === 'GET' && $path === 'health') {
        api_json_response(['ok' => true, 'service' => 'tadabbur-academy-api', 'database' => 'sqlite']);
    }

    if ($method === 'GET' && $path === 'csrf') {
        api_json_response(['ok' => true, 'csrfToken' => api_csrf_token()]);
    }

    if ($method === 'GET' && $path === 'auth/me') {
        $userId = (int) ($_SESSION['user_id'] ?? 0);
        if ($userId <= 0) {
            api_json_response(['ok' => true, 'authenticated' => false, 'csrfToken' => api_csrf_token()]);
        }
        $user = api_current_user($db);
        api_json_response([
            'ok' => true,
            'authenticated' => true,
            'user' => api_public_user($user),
            'csrfToken' => api_csrf_token(),
        ]);
    }

    if ($method === 'POST' && $path === 'auth/register') {
        api_require_csrf();
        $body = api_request_json();
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $displayName = trim((string) ($body['displayName'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        $role = (string) ($body['role'] ?? '');
        $phone = api_normalize_phone(isset($body['phone']) ? (string) $body['phone'] : null);

        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
            api_error('INVALID_EMAIL', 422);
        }
        if ($displayName === '' || api_text_length($displayName) > 120) {
            api_error('INVALID_DISPLAY_NAME', 422);
        }
        if (strlen($password) < 10 || strlen($password) > 200) {
            api_error('PASSWORD_POLICY_FAILED', 422, ['minimumLength' => 10]);
        }
        if (!in_array($role, ['student', 'ustad', 'principal'], true)) {
            api_error('INVALID_REGISTRATION_ROLE', 422);
        }

        $academyCode = strtoupper(trim((string) ($body['academyCode'] ?? '')));
        $db->beginTransaction();

        if ($role === 'principal') {
            if ($academyCode === '') {
                $academyName = trim((string) ($body['academyName'] ?? ''));
                if ($academyName === '') {
                    $academyName = 'MDOHS Madrasa';
                }
                $academyCode = strtoupper(api_slug($academyName)) . '-' . strtoupper(bin2hex(random_bytes(2)));
                $insertAcademy = $db->prepare(
                    'INSERT INTO academies(name, code, status, room_slug, created_at) VALUES(?,?,?,?,?)'
                );
                $insertAcademy->execute([$academyName, $academyCode, 'pending', bin2hex(random_bytes(24)), api_now()]);
            }
            $academyStmt = $db->prepare('SELECT * FROM academies WHERE code = ?');
            $academyStmt->execute([$academyCode]);
            $academy = $academyStmt->fetch();
            if (!$academy || !in_array($academy['status'], ['pending', 'approved'], true)) {
                $db->rollBack();
                api_error('ACADEMY_NOT_AVAILABLE', 404);
            }
            if (!empty($academy['principal_user_id'])) {
                $db->rollBack();
                api_error('PRINCIPAL_ALREADY_REGISTERED', 409);
            }
            $existingPrincipal = $db->prepare(
                'SELECT COUNT(*) FROM users WHERE academy_id = ? AND role = ? AND status IN (?,?)'
            );
            $existingPrincipal->execute([(int) $academy['id'], 'principal', 'pending', 'approved']);
            if ((int) $existingPrincipal->fetchColumn() > 0) {
                $db->rollBack();
                api_error('PRINCIPAL_ALREADY_REGISTERED', 409);
            }
        } else {
            if ($academyCode === '') {
                $db->rollBack();
                api_error('ACADEMY_CODE_REQUIRED', 422);
            }
            $academyStmt = $db->prepare('SELECT * FROM academies WHERE code = ? AND status = ?');
            $academyStmt->execute([$academyCode, 'approved']);
            $academy = $academyStmt->fetch();
            if (!$academy) {
                $db->rollBack();
                api_error('ACADEMY_NOT_APPROVED_OR_NOT_FOUND', 404);
            }
        }

        $insertUser = $db->prepare(
            'INSERT INTO users(academy_id, email, phone, display_name, password_hash, role, status, created_at)
             VALUES(?,?,?,?,?,?,?,?)'
        );
        $insertUser->execute([
            (int) $academy['id'],
            $email,
            $phone,
            $displayName,
            password_hash($password, PASSWORD_DEFAULT),
            $role,
            'pending',
            api_now(),
        ]);
        $userId = (int) $db->lastInsertId();

        if ($role === 'principal') {
            $db->prepare('INSERT INTO principal_profiles(user_id, designation) VALUES(?,?)')
                ->execute([$userId, trim((string) ($body['designation'] ?? 'Principal')) ?: 'Principal']);
        } elseif ($role === 'ustad') {
            $db->prepare('INSERT INTO ustad_profiles(user_id, specialty, status) VALUES(?,?,?)')
                ->execute([$userId, trim((string) ($body['specialty'] ?? '')) ?: null, 'pending']);
        } else {
            $db->prepare(
                'INSERT INTO student_profiles(user_id, status, guardian_name, guardian_phone) VALUES(?,?,?,?)'
            )->execute([
                $userId,
                'pending',
                trim((string) ($body['guardianName'] ?? '')) ?: null,
                api_normalize_phone(isset($body['guardianPhone']) ? (string) $body['guardianPhone'] : null),
            ]);
        }

        $db->prepare(
            'INSERT INTO approval_requests(academy_id, user_id, requested_role, status, requested_at)
             VALUES(?,?,?,?,?)'
        )->execute([(int) $academy['id'], $userId, $role, 'pending', api_now()]);

        api_audit($db, (int) $academy['id'], $userId, 'registration.submitted', 'user', (string) $userId, [
            'role' => $role,
            'approvalRequired' => true,
        ]);
        $db->commit();

        api_json_response([
            'ok' => true,
            'status' => 'pending',
            'message' => 'Registration submitted for approval.',
            'userId' => $userId,
            'role' => $role,
            'academyCode' => $academyCode,
        ], 202);
    }

    if ($method === 'POST' && $path === 'auth/login') {
        api_require_csrf();
        $body = api_request_json();
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
            api_error('INVALID_CREDENTIALS', 422);
        }
        api_rate_limit($db, $email);
        $stmt = $db->prepare(
            'SELECT u.*, a.name AS academy_name, a.code AS academy_code, a.status AS academy_status
             FROM users u LEFT JOIN academies a ON a.id = u.academy_id WHERE u.email = ?'
        );
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            api_record_login_result($db, $email, false);
            api_error('INVALID_CREDENTIALS', 401);
        }
        if ($user['status'] !== 'approved') {
            api_record_login_result($db, $email, false);
            api_error('ACCOUNT_NOT_APPROVED', 403, ['status' => $user['status']]);
        }
        if ($user['role'] !== 'vartex_admin' && $user['academy_status'] !== 'approved') {
            api_record_login_result($db, $email, false);
            api_error('ACADEMY_NOT_APPROVED', 403);
        }
        api_record_login_result($db, $email, true);
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        $db->prepare('UPDATE users SET last_login = ? WHERE id = ?')->execute([api_now(), (int) $user['id']]);
        api_audit($db, $user['academy_id'] !== null ? (int) $user['academy_id'] : null, (int) $user['id'], 'auth.login', 'user', (string) $user['id']);
        api_json_response([
            'ok' => true,
            'authenticated' => true,
            'user' => api_public_user($user),
            'csrfToken' => api_csrf_token(),
        ]);
    }

    if ($method === 'POST' && $path === 'auth/logout') {
        api_require_csrf();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], (bool) $params['secure'], (bool) $params['httponly']);
        }
        session_destroy();
        api_json_response(['ok' => true]);
    }

    if ($method === 'POST' && $path === 'admin/bootstrap') {
        api_require_csrf();
        $body = api_request_json();
        $expectedKey = getenv('TADABBUR_ADMIN_BOOTSTRAP_KEY') ?: '';
        if ($expectedKey === '') {
            api_error('ADMIN_BOOTSTRAP_NOT_CONFIGURED', 503);
        }
        if (!hash_equals($expectedKey, (string) ($body['bootstrapKey'] ?? ''))) {
            api_error('INVALID_BOOTSTRAP_KEY', 403);
        }
        $count = (int) $db->query("SELECT COUNT(*) FROM users WHERE role = 'vartex_admin'")->fetchColumn();
        if ($count > 0) {
            api_error('ADMIN_ALREADY_BOOTSTRAPPED', 409);
        }
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $name = trim((string) ($body['displayName'] ?? 'Vartex Admin'));
        $password = (string) ($body['password'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 14 || $name === '') {
            api_error('INVALID_ADMIN_DETAILS', 422);
        }
        $stmt = $db->prepare(
            'INSERT INTO users(academy_id,email,phone,display_name,password_hash,role,status,created_at,approved_at)
             VALUES(NULL,?,NULL,?,?,?, ?,?,?)'
        );
        $now = api_now();
        $stmt->execute([$email, $name, password_hash($password, PASSWORD_DEFAULT), 'vartex_admin', 'approved', $now, $now]);
        $id = (int) $db->lastInsertId();
        api_audit($db, null, $id, 'admin.bootstrap', 'user', (string) $id);
        api_json_response(['ok' => true, 'status' => 'approved', 'userId' => $id], 201);
    }

    if ($method === 'GET' && $path === 'drive/connect-url') {
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        if (!api_drive_configured()) {
            api_error('GOOGLE_DRIVE_NOT_CONFIGURED', 503);
        }
        $state = bin2hex(random_bytes(32));
        $_SESSION['drive_oauth_state'] = $state;
        $_SESSION['drive_oauth_academy_id'] = (int) $user['academy_id'];
        $params = [
            'client_id' => getenv('GOOGLE_DRIVE_CLIENT_ID'),
            'redirect_uri' => getenv('GOOGLE_DRIVE_REDIRECT_URI'),
            'response_type' => 'code',
            'scope' => 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email',
            'access_type' => 'offline',
            'prompt' => 'consent',
            'include_granted_scopes' => 'true',
            'state' => $state,
        ];
        api_json_response([
            'ok' => true,
            'authUrl' => 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query($params),
        ]);
    }

    if ($method === 'GET' && $path === 'drive/callback') {
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $state = (string) ($_GET['state'] ?? '');
        $expectedState = (string) ($_SESSION['drive_oauth_state'] ?? '');
        $stateAcademy = (int) ($_SESSION['drive_oauth_academy_id'] ?? 0);
        if ($state === '' || $expectedState === '' || !hash_equals($expectedState, $state) ||
            $stateAcademy !== (int) $user['academy_id']) {
            api_error('GOOGLE_DRIVE_OAUTH_STATE_INVALID', 400);
        }
        if (isset($_GET['error'])) {
            unset($_SESSION['drive_oauth_state'], $_SESSION['drive_oauth_academy_id']);
            api_error('GOOGLE_DRIVE_OAUTH_DENIED', 400);
        }
        $code = (string) ($_GET['code'] ?? '');
        if ($code === '' || !api_drive_configured()) {
            api_error('GOOGLE_DRIVE_OAUTH_CODE_OR_CONFIG_MISSING', 400);
        }

        $curl = curl_init('https://oauth2.googleapis.com/token');
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => http_build_query([
                'code' => $code,
                'client_id' => getenv('GOOGLE_DRIVE_CLIENT_ID'),
                'client_secret' => getenv('GOOGLE_DRIVE_CLIENT_SECRET'),
                'redirect_uri' => getenv('GOOGLE_DRIVE_REDIRECT_URI'),
                'grant_type' => 'authorization_code',
            ]),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        ]);
        $tokenBody = curl_exec($curl);
        $tokenStatus = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        $tokenError = curl_error($curl);
        curl_close($curl);
        if ($tokenBody === false || $tokenStatus < 200 || $tokenStatus >= 300) {
            error_log('Tadabbur Google Drive OAuth exchange failed: ' . ($tokenError ?: 'HTTP ' . $tokenStatus));
            api_error('GOOGLE_DRIVE_OAUTH_EXCHANGE_FAILED', 502);
        }
        $tokenData = json_decode((string) $tokenBody, true);
        if (!is_array($tokenData) || empty($tokenData['access_token'])) {
            api_error('GOOGLE_DRIVE_OAUTH_TOKEN_INVALID', 502);
        }

        $refreshToken = (string) ($tokenData['refresh_token'] ?? '');
        if ($refreshToken === '') {
            $existing = $db->prepare(
                'SELECT refresh_token_encrypted FROM academy_drive_credentials WHERE academy_id = ?'
            );
            $existing->execute([(int) $user['academy_id']]);
            $encryptedExisting = $existing->fetchColumn();
            if ($encryptedExisting) {
                $refreshToken = api_drive_decrypt((string) $encryptedExisting);
            }
        }
        if ($refreshToken === '') {
            api_error('GOOGLE_DRIVE_REFRESH_TOKEN_MISSING', 502);
        }

        $accessToken = (string) $tokenData['access_token'];
        $profile = api_drive_http(
            'GET',
            'https://www.googleapis.com/oauth2/v2/userinfo',
            $accessToken
        );
        $connectedEmail = (string) ($profile['email'] ?? '');
        if ($connectedEmail === '') {
            api_error('GOOGLE_DRIVE_ACCOUNT_EMAIL_UNAVAILABLE', 502);
        }
        $academy = api_get_academy($db, (int) $user['academy_id']);
        $folderId = api_drive_create_archive_folder($accessToken, (string) $academy['name']);

        $db->prepare(
            'INSERT INTO academy_drive_credentials(academy_id,refresh_token_encrypted,folder_id,connected_email,connected_at)
             VALUES(?,?,?,?,?)
             ON CONFLICT(academy_id) DO UPDATE SET
               refresh_token_encrypted = excluded.refresh_token_encrypted,
               folder_id = excluded.folder_id,
               connected_email = excluded.connected_email,
               connected_at = excluded.connected_at'
        )->execute([
            (int) $user['academy_id'],
            api_drive_encrypt($refreshToken),
            $folderId,
            $connectedEmail,
            api_now(),
        ]);
        unset($_SESSION['drive_oauth_state'], $_SESSION['drive_oauth_academy_id']);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'drive.connected', 'academy', (string) $user['academy_id'], [
            'connectedEmail' => $connectedEmail,
            'folderId' => $folderId,
        ]);
        api_json_response(['ok' => true, 'connected' => true, 'connectedEmail' => $connectedEmail]);
    }

    if ($method === 'GET' && $path === 'drive/status') {
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $stmt = $db->prepare(
            'SELECT connected_email, folder_id, connected_at FROM academy_drive_credentials WHERE academy_id = ?'
        );
        $stmt->execute([(int) $user['academy_id']]);
        $credential = $stmt->fetch();
        api_json_response([
            'ok' => true,
            'connected' => (bool) $credential,
            'connectedEmail' => $credential['connected_email'] ?? null,
            'connectedAt' => $credential['connected_at'] ?? null,
        ]);
    }

    if ($method === 'GET' && $path === 'approvals') {
        $user = api_current_user($db);
        if ($user['role'] === 'vartex_admin') {
            $stmt = $db->query(
                "SELECT ar.id, ar.user_id, ar.academy_id, ar.requested_role, ar.status, ar.requested_at,
                        u.display_name, u.email, u.phone, a.name AS academy_name, a.code AS academy_code
                 FROM approval_requests ar
                 JOIN users u ON u.id = ar.user_id
                 JOIN academies a ON a.id = ar.academy_id
                 WHERE ar.status = 'pending' AND ar.requested_role = 'principal'
                 ORDER BY ar.requested_at"
            );
        } elseif ($user['role'] === 'principal') {
            $stmt = $db->prepare(
                "SELECT ar.id, ar.user_id, ar.academy_id, ar.requested_role, ar.status, ar.requested_at,
                        u.display_name, u.email, u.phone, a.name AS academy_name, a.code AS academy_code
                 FROM approval_requests ar
                 JOIN users u ON u.id = ar.user_id
                 JOIN academies a ON a.id = ar.academy_id
                 WHERE ar.academy_id = ? AND ar.status = 'pending' AND ar.requested_role IN ('student','ustad')
                 ORDER BY ar.requested_at"
            );
            $stmt->execute([(int) $user['academy_id']]);
        } else {
            api_error('FORBIDDEN', 403);
        }
        api_json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST' && count($segments) === 3 && $segments[0] === 'approvals' && $segments[2] === 'decision') {
        api_require_csrf();
        $user = api_current_user($db);
        $body = api_request_json();
        $decision = (string) ($body['decision'] ?? '');
        if (!in_array($decision, ['approve', 'reject'], true)) {
            api_error('INVALID_DECISION', 422);
        }
        $stmt = $db->prepare(
            'SELECT ar.*, u.role AS actual_role, u.status AS user_status
             FROM approval_requests ar JOIN users u ON u.id = ar.user_id WHERE ar.id = ?'
        );
        $stmt->execute([(int) $segments[1]]);
        $request = $stmt->fetch();
        if (!$request || $request['status'] !== 'pending') {
            api_error('APPROVAL_NOT_FOUND_OR_ALREADY_DECIDED', 404);
        }
        if ($user['role'] === 'vartex_admin') {
            if ($request['requested_role'] !== 'principal') {
                api_error('FORBIDDEN', 403);
            }
        } elseif ($user['role'] === 'principal') {
            if ((int) $request['academy_id'] !== (int) $user['academy_id'] ||
                !in_array($request['requested_role'], ['student', 'ustad'], true)) {
                api_error('FORBIDDEN', 403);
            }
        } else {
            api_error('FORBIDDEN', 403);
        }

        $db->beginTransaction();
        $newStatus = $decision === 'approve' ? 'approved' : 'rejected';
        $now = api_now();
        $db->prepare(
            'UPDATE approval_requests SET status = ?, decided_at = ?, decided_by = ?, decision_note = ? WHERE id = ?'
        )->execute([$newStatus, $now, (int) $user['id'], trim((string) ($body['note'] ?? '')) ?: null, (int) $request['id']]);
        $db->prepare('UPDATE users SET status = ?, approved_at = ?, approved_by = ? WHERE id = ?')
            ->execute([$newStatus, $decision === 'approve' ? $now : null, (int) $user['id'], (int) $request['user_id']]);

        if ($request['requested_role'] === 'principal') {
            $academyStatus = $decision === 'approve' ? 'approved' : 'rejected';
            $principalId = $decision === 'approve' ? (int) $request['user_id'] : null;
            $db->prepare('UPDATE academies SET status = ?, principal_user_id = ? WHERE id = ?')
                ->execute([$academyStatus, $principalId, (int) $request['academy_id']]);
        } elseif ($request['requested_role'] === 'student') {
            $db->prepare('UPDATE student_profiles SET status = ?, admitted_at = ? WHERE user_id = ?')
                ->execute([$decision === 'approve' ? 'active' : 'pending', $decision === 'approve' ? $now : null, (int) $request['user_id']]);
        } elseif ($request['requested_role'] === 'ustad') {
            $db->prepare('UPDATE ustad_profiles SET status = ? WHERE user_id = ?')
                ->execute([$decision === 'approve' ? 'active' : 'pending', (int) $request['user_id']]);
        }

        api_audit(
            $db,
            (int) $request['academy_id'],
            (int) $user['id'],
            'registration.' . $newStatus,
            'user',
            (string) $request['user_id'],
            ['role' => $request['requested_role'], 'approvalId' => (int) $request['id']]
        );
        $db->commit();
        api_json_response(['ok' => true, 'approvalId' => (int) $request['id'], 'status' => $newStatus]);
    }

    if ($method === 'GET' && $path === 'academy') {
        $user = api_current_user($db);
        if ($user['role'] === 'vartex_admin') {
            $code = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
            $stmt = $db->prepare('SELECT id FROM academies WHERE code = ?');
            $stmt->execute([$code]);
            $academyId = (int) $stmt->fetchColumn();
            if ($academyId <= 0) api_error('ACADEMY_NOT_FOUND', 404);
        } else {
            $academyId = (int) $user['academy_id'];
        }
        api_json_response(['ok' => true, 'academy' => api_get_academy($db, $academyId)]);
    }

    if ($method === 'PATCH' && $path === 'academy') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $body = api_request_json();
        $fields = [];
        $values = [];
        if (isset($body['name'])) {
            $name = trim((string) $body['name']);
            if ($name === '' || api_text_length($name) > 150) api_error('INVALID_ACADEMY_NAME', 422);
            $fields[] = 'name = ?';
            $values[] = $name;
        }
        if (isset($body['brandColor'])) {
            $color = (string) $body['brandColor'];
            if (!preg_match('/^#[0-9a-fA-F]{6}$/', $color)) api_error('INVALID_BRAND_COLOR', 422);
            $fields[] = 'brand_color = ?';
            $values[] = $color;
        }
        if (array_key_exists('logoUrl', $body)) {
            $logo = trim((string) $body['logoUrl']);
            if ($logo !== '' && !preg_match('#^(https://|/)#i', $logo)) api_error('INVALID_LOGO_URL', 422);
            $fields[] = 'logo_url = ?';
            $values[] = $logo !== '' ? $logo : null;
        }
        if (!$fields) api_error('NO_CHANGES', 422);
        $values[] = (int) $user['academy_id'];
        $db->prepare('UPDATE academies SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($values);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'academy.updated', 'academy', (string) $user['academy_id'], $body);
        api_json_response(['ok' => true, 'academy' => api_get_academy($db, (int) $user['academy_id'])]);
    }

    if ($method === 'GET' && $path === 'students') {
        $user = api_current_user($db);
        $academyId = null;
        if ($user['role'] === 'vartex_admin') {
            $code = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
            $stmt = $db->prepare('SELECT id FROM academies WHERE code = ?');
            $stmt->execute([$code]);
            $academyId = (int) $stmt->fetchColumn();
            if ($academyId <= 0) api_error('ACADEMY_NOT_FOUND', 404);
        }
        api_json_response(['ok' => true, 'items' => api_student_rows($db, $user, $academyId)]);
    }

    if ($method === 'PATCH' && count($segments) === 2 && $segments[0] === 'students' && ctype_digit($segments[1])) {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $studentId = (int) $segments[1];
        $body = api_request_json();
        $stmt = $db->prepare(
            'SELECT sp.*, u.academy_id FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.user_id = ?'
        );
        $stmt->execute([$studentId]);
        $student = $stmt->fetch();
        if (!$student || (int) $student['academy_id'] !== (int) $user['academy_id']) api_error('STUDENT_NOT_FOUND', 404);

        $name = isset($body['displayName']) ? trim((string) $body['displayName']) : null;
        if ($name !== null && ($name === '' || api_text_length($name) > 120)) api_error('INVALID_DISPLAY_NAME', 422);
        $roll = array_key_exists('roll', $body) ? trim((string) $body['roll']) : $student['roll'];
        $level = array_key_exists('level', $body) ? ($body['level'] === '' ? null : (string) $body['level']) : $student['level'];
        if ($level !== null && !in_array($level, ['primary', 'mid', 'pro'], true)) api_error('INVALID_STUDENT_LEVEL', 422);
        $guardianPhone = array_key_exists('guardianPhone', $body)
            ? api_normalize_phone((string) $body['guardianPhone'])
            : $student['guardian_phone'];
        $ustadId = array_key_exists('ustadUserId', $body)
            ? ($body['ustadUserId'] === null || $body['ustadUserId'] === '' ? null : (int) $body['ustadUserId'])
            : ($student['ustad_user_id'] !== null ? (int) $student['ustad_user_id'] : null);

        if ($ustadId !== null) {
            $check = $db->prepare(
                "SELECT COUNT(*) FROM users u JOIN ustad_profiles p ON p.user_id = u.id
                 WHERE u.id = ? AND u.academy_id = ? AND u.role = 'ustad' AND u.status = 'approved' AND p.status = 'active'"
            );
            $check->execute([$ustadId, (int) $user['academy_id']]);
            if ((int) $check->fetchColumn() !== 1) api_error('USTAD_NOT_AVAILABLE', 422);
        }

        $db->beginTransaction();
        if ($name !== null) {
            $db->prepare('UPDATE users SET display_name = ? WHERE id = ?')->execute([$name, $studentId]);
        }
        $db->prepare(
            'UPDATE student_profiles SET roll = ?, level = ?, ustad_user_id = ?, guardian_phone = ? WHERE user_id = ?'
        )->execute([$roll !== '' ? $roll : null, $level, $ustadId, $guardianPhone, $studentId]);

        $oldUstad = $student['ustad_user_id'] !== null ? (int) $student['ustad_user_id'] : null;
        $oldLevel = $student['level'];
        if ($oldUstad !== $ustadId || $oldLevel !== $level) {
            $db->prepare(
                'UPDATE student_assignments SET ended_at = ? WHERE student_user_id = ? AND ended_at IS NULL'
            )->execute([api_now(), $studentId]);
            if ($ustadId !== null) {
                $db->prepare(
                    'INSERT INTO student_assignments(academy_id,student_user_id,ustad_user_id,level,assigned_by,started_at)
                     VALUES(?,?,?,?,?,?)'
                )->execute([(int) $user['academy_id'], $studentId, $ustadId, $level, (int) $user['id'], api_now()]);
            }
        }
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'student.updated', 'student', (string) $studentId, [
            'roll' => $roll,
            'level' => $level,
            'ustadUserId' => $ustadId,
        ]);
        $db->commit();
        api_json_response(['ok' => true, 'studentUserId' => $studentId]);
    }

    if ($method === 'POST' && count($segments) === 3 && $segments[0] === 'students' && $segments[2] === 'release') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $studentId = (int) $segments[1];
        $stmt = $db->prepare(
            'SELECT u.academy_id FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.user_id = ?'
        );
        $stmt->execute([$studentId]);
        $academyId = $stmt->fetchColumn();
        if (!$academyId || (int) $academyId !== (int) $user['academy_id']) api_error('STUDENT_NOT_FOUND', 404);
        $db->beginTransaction();
        $db->prepare("UPDATE student_profiles SET status = 'released', released_at = ? WHERE user_id = ?")
            ->execute([api_now(), $studentId]);
        $db->prepare("UPDATE users SET status = 'suspended' WHERE id = ?")->execute([$studentId]);
        $db->prepare(
            "UPDATE student_assignments SET ended_at = ? WHERE student_user_id = ? AND ended_at IS NULL"
        )->execute([api_now(), $studentId]);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'student.released', 'student', (string) $studentId);
        $db->commit();
        api_json_response(['ok' => true, 'status' => 'released']);
    }

    if ($method === 'GET' && $path === 'ustads') {
        $user = api_current_user($db);
        $academyId = null;
        if ($user['role'] === 'vartex_admin') {
            $code = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
            $stmt = $db->prepare('SELECT id FROM academies WHERE code = ?');
            $stmt->execute([$code]);
            $academyId = (int) $stmt->fetchColumn();
            if ($academyId <= 0) api_error('ACADEMY_NOT_FOUND', 404);
        }
        api_json_response(['ok' => true, 'items' => api_ustad_rows($db, $user, $academyId)]);
    }

    if ($method === 'PATCH' && count($segments) === 2 && $segments[0] === 'ustads' && ctype_digit($segments[1])) {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $ustadId = (int) $segments[1];
        $body = api_request_json();
        $stmt = $db->prepare(
            "SELECT u.academy_id FROM users u JOIN ustad_profiles p ON p.user_id = u.id
             WHERE u.id = ? AND u.role = 'ustad'"
        );
        $stmt->execute([$ustadId]);
        $academyId = $stmt->fetchColumn();
        if (!$academyId || (int) $academyId !== (int) $user['academy_id']) api_error('USTAD_NOT_FOUND', 404);

        if (isset($body['displayName'])) {
            $name = trim((string) $body['displayName']);
            if ($name === '' || api_text_length($name) > 120) api_error('INVALID_DISPLAY_NAME', 422);
            $db->prepare('UPDATE users SET display_name = ? WHERE id = ?')->execute([$name, $ustadId]);
        }
        if (array_key_exists('phone', $body)) {
            $phone = api_normalize_phone((string) $body['phone']);
            $db->prepare('UPDATE users SET phone = ? WHERE id = ?')->execute([$phone, $ustadId]);
        }
        if (array_key_exists('specialty', $body)) {
            $specialty = trim((string) $body['specialty']);
            $db->prepare('UPDATE ustad_profiles SET specialty = ? WHERE user_id = ?')
                ->execute([$specialty !== '' ? $specialty : null, $ustadId]);
        }
        if (isset($body['status'])) {
            if (!in_array($body['status'], ['active', 'inactive'], true)) api_error('INVALID_USTAD_STATUS', 422);
            $db->prepare('UPDATE ustad_profiles SET status = ? WHERE user_id = ?')->execute([$body['status'], $ustadId]);
        }
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'ustad.updated', 'ustad', (string) $ustadId, $body);
        api_json_response(['ok' => true, 'ustadUserId' => $ustadId]);
    }

    if ($method === 'GET' && $path === 'principal') {
        $user = api_current_user($db);
        if ($user['role'] === 'principal') {
            $principalId = (int) $user['id'];
        } elseif ($user['role'] === 'vartex_admin') {
            $code = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
            $stmt = $db->prepare('SELECT principal_user_id FROM academies WHERE code = ?');
            $stmt->execute([$code]);
            $principalId = (int) $stmt->fetchColumn();
            if ($principalId <= 0) api_error('PRINCIPAL_NOT_FOUND', 404);
        } else {
            api_error('FORBIDDEN', 403);
        }
        $stmt = $db->prepare(
            'SELECT u.id AS user_id, u.display_name, u.email, u.phone, p.designation
             FROM users u JOIN principal_profiles p ON p.user_id = u.id WHERE u.id = ?'
        );
        $stmt->execute([$principalId]);
        api_json_response(['ok' => true, 'principal' => $stmt->fetch()]);
    }

    if ($method === 'PATCH' && $path === 'principal') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $body = api_request_json();
        if (isset($body['displayName'])) {
            $name = trim((string) $body['displayName']);
            if ($name === '' || api_text_length($name) > 120) api_error('INVALID_DISPLAY_NAME', 422);
            $db->prepare('UPDATE users SET display_name = ? WHERE id = ?')->execute([$name, (int) $user['id']]);
        }
        if (array_key_exists('phone', $body)) {
            $phone = api_normalize_phone((string) $body['phone']);
            $db->prepare('UPDATE users SET phone = ? WHERE id = ?')->execute([$phone, (int) $user['id']]);
        }
        if (isset($body['designation'])) {
            $designation = trim((string) $body['designation']);
            if ($designation === '') api_error('INVALID_DESIGNATION', 422);
            $db->prepare('UPDATE principal_profiles SET designation = ? WHERE user_id = ?')
                ->execute([$designation, (int) $user['id']]);
        }
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'principal.updated', 'principal', (string) $user['id'], $body);
        api_json_response(['ok' => true]);
    }

    if ($method === 'GET' && $path === 'room') {
        $user = api_current_user($db);
        if ($user['role'] === 'vartex_admin') {
            $code = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
            $stmt = $db->prepare('SELECT * FROM academies WHERE code = ?');
            $stmt->execute([$code]);
            $academy = $stmt->fetch();
            if (!$academy) api_error('ACADEMY_NOT_FOUND', 404);
        } else {
            $academy = api_get_academy($db, (int) $user['academy_id']);
        }
        $domain = preg_replace('/[^a-z0-9.-]/i', '', getenv('JITSI_DOMAIN') ?: 'meet.ffmuc.net');
        $room = 'Tadabbur-' . $academy['room_slug'];
        $token = api_jitsi_token($user, $domain, $room);
        $url = 'https://' . $domain . '/' . rawurlencode($room);
        if ($token !== null) {
            $url .= '?jwt=' . rawurlencode($token);
        }
        $url .= '#config.startAudioOnly=true&config.startWithVideoMuted=true&config.prejoinPageEnabled=false';
        api_json_response([
            'ok' => true,
            'roomUrl' => $url,
            'jitsiDomain' => $domain,
            'jwtConfigured' => $token !== null,
            'accessMode' => $token !== null ? 'jitsi-jwt' : 'unguessable-room-name',
            'securityNote' => $token !== null
                ? 'Jitsi JWT is enabled; the Jitsi host must be configured with the matching app ID and secret.'
                : 'The room URL is login-gated in this application but is not access-controlled by the public Jitsi host. Configure JITSI_APP_ID and JITSI_APP_SECRET on a JWT-enabled Jitsi server for enforced private rooms.',
        ]);
    }

    if ($method === 'GET' && $path === 'audit-logs') {
        $user = api_current_user($db);
        if (!in_array($user['role'], ['principal', 'vartex_admin'], true)) api_error('FORBIDDEN', 403);
        if ($user['role'] === 'principal') {
            $academyId = (int) $user['academy_id'];
        } else {
            $code = strtoupper(trim((string) ($_GET['academyCode'] ?? '')));
            $stmt = $db->prepare('SELECT id FROM academies WHERE code = ?');
            $stmt->execute([$code]);
            $academyId = (int) $stmt->fetchColumn();
            if ($academyId <= 0) api_error('ACADEMY_NOT_FOUND', 404);
        }
        $limit = max(1, min(200, (int) ($_GET['limit'] ?? 100)));
        $stmt = $db->prepare(
            'SELECT id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at
             FROM audit_logs WHERE academy_id = ? ORDER BY id DESC LIMIT ?'
        );
        $stmt->bindValue(1, $academyId, PDO::PARAM_INT);
        $stmt->bindValue(2, $limit, PDO::PARAM_INT);
        $stmt->execute();
        api_json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST' && count($segments) === 3 && $segments[0] === 'audio' && $segments[2] === 'backup') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        if (!api_drive_configured()) {
            api_error('GOOGLE_DRIVE_NOT_CONFIGURED', 503);
        }
        $audioStmt = $db->prepare('SELECT * FROM audio_files WHERE id = ? AND academy_id = ?');
        $audioStmt->execute([$segments[1], (int) $user['academy_id']]);
        $audio = $audioStmt->fetch();
        if (!$audio || $audio['deleted_at'] !== null) {
            api_error('AUDIO_NOT_FOUND', 404);
        }
        if ($audio['backup_status'] === 'verified') {
            api_json_response([
                'ok' => true,
                'backupStatus' => 'verified',
                'driveFileId' => $audio['drive_file_id'],
                'verifiedAt' => $audio['drive_verified_at'],
            ]);
        }
        $credentialCheck = $db->prepare(
            'SELECT COUNT(*) FROM academy_drive_credentials WHERE academy_id = ? AND folder_id IS NOT NULL'
        );
        $credentialCheck->execute([(int) $user['academy_id']]);
        if ((int) $credentialCheck->fetchColumn() !== 1) {
            api_error('GOOGLE_DRIVE_NOT_CONNECTED', 409);
        }

        $db->prepare("UPDATE audio_files SET backup_status = 'pending' WHERE id = ?")
            ->execute([$audio['id']]);
        try {
            $academy = api_get_academy($db, (int) $user['academy_id']);
            $driveFileId = api_drive_upload_and_verify($db, $audio, $academy);
            $verifiedAt = api_now();
            $db->prepare(
                "UPDATE audio_files SET backup_status = 'verified', drive_file_id = ?, drive_verified_at = ? WHERE id = ?"
            )->execute([$driveFileId, $verifiedAt, $audio['id']]);
            api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'audio.drive_backup_verified', 'audio', (string) $audio['id'], [
                'driveFileId' => $driveFileId,
                'sizeBytes' => (int) $audio['size_bytes'],
            ]);
            api_json_response([
                'ok' => true,
                'backupStatus' => 'verified',
                'driveFileId' => $driveFileId,
                'verifiedAt' => $verifiedAt,
            ]);
        } catch (Throwable $e) {
            $db->prepare("UPDATE audio_files SET backup_status = 'failed' WHERE id = ?")
                ->execute([$audio['id']]);
            error_log('Tadabbur Google Drive backup failed for ' . $audio['id'] . ': ' . $e->getMessage());
            api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'audio.drive_backup_failed', 'audio', (string) $audio['id']);
            api_error('GOOGLE_DRIVE_BACKUP_FAILED_LOCAL_RETAINED', 502);
        }
    }

    if ($method === 'POST' && $path === 'audio') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['student', 'ustad', 'principal']);
        if (!isset($_FILES['audio']) || !is_uploaded_file($_FILES['audio']['tmp_name'])) {
            api_error('AUDIO_FILE_REQUIRED', 422);
        }
        $file = $_FILES['audio'];
        if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) api_error('AUDIO_UPLOAD_FAILED', 400);
        if ((int) $file['size'] <= 0 || (int) $file['size'] > 30 * 1024 * 1024) {
            api_error('AUDIO_SIZE_LIMIT', 413, ['maxBytes' => 30 * 1024 * 1024]);
        }
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']) ?: '';
        $extensions = [
            'audio/webm' => 'webm',
            'audio/ogg' => 'ogg',
            'audio/wav' => 'wav',
            'audio/x-wav' => 'wav',
            'audio/mpeg' => 'mp3',
            'audio/mp4' => 'm4a',
            'audio/aac' => 'aac',
        ];
        if (!isset($extensions[$mime])) api_error('UNSUPPORTED_AUDIO_FORMAT', 415, ['mimeType' => $mime]);

        $id = bin2hex(random_bytes(16));
        $relative = 'audio/' . (int) $user['academy_id'] . '/' . $id . '.' . $extensions[$mime];
        $target = api_safe_audio_path($relative);
        $directory = dirname($target);
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
            api_error('AUDIO_STORAGE_UNAVAILABLE', 500);
        }
        if (!move_uploaded_file($file['tmp_name'], $target)) {
            api_error('AUDIO_STORAGE_FAILED', 500);
        }
        $now = api_now();
        $expires = gmdate('Y-m-d\TH:i:s\Z', time() + 48 * 3600);
        $db->prepare(
            'INSERT INTO audio_files(id,academy_id,uploaded_by,relative_path,mime_type,size_bytes,created_at,expires_at,backup_status)
             VALUES(?,?,?,?,?,?,?,?,?)'
        )->execute([$id, (int) $user['academy_id'], (int) $user['id'], $relative, $mime, (int) $file['size'], $now, $expires, 'not_requested']);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'audio.uploaded', 'audio', $id, [
            'mimeType' => $mime,
            'sizeBytes' => (int) $file['size'],
            'expiresAt' => $expires,
        ]);
        api_json_response(['ok' => true, 'audioId' => $id, 'expiresAt' => $expires], 201);
    }

    api_error('ROUTE_NOT_FOUND', 404);
} catch (PDOException $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    error_log('Tadabbur API database error: ' . $e->getMessage());
    if (str_contains($e->getMessage(), 'UNIQUE constraint failed')) {
        api_error('DUPLICATE_ACCOUNT_OR_VALUE', 409);
    }
    api_error('DATABASE_ERROR', 500);
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    error_log('Tadabbur API error: ' . $e->getMessage());
    api_error('INTERNAL_SERVER_ERROR', 500);
}
