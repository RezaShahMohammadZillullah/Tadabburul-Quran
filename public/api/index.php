<?php
declare(strict_types=1);

require_once __DIR__ . '/lib.php';
require_once __DIR__ . '/drive.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');
header('Permissions-Policy: camera=(), microphone=(self), geolocation=()');

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
// Keep staging authentication cookies separate from Live, even in the same browser.
$scriptPath = (string) (parse_url($_SERVER['SCRIPT_NAME'] ?? '', PHP_URL_PATH) ?: '');
$appBasePath = dirname(dirname($scriptPath));
$isStagingDeployment = basename($appBasePath) === 'academy-update';
session_name($isStagingDeployment ? 'tadabbur_academy_staging_session' : 'tadabbur_academy_session');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => $isStagingDeployment ? rtrim($appBasePath, '/') . '/' : '/',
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

function api_generate_temporary_password(int $length = 12): string {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    $password = '';
    $max = strlen($alphabet) - 1;
    for ($i = 0; $i < $length; $i++) {
        $password .= $alphabet[random_int(0, $max)];
    }
    return $password;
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
            'id' => (string) $user['id'],
            'academyId' => (string) $user['academy_id'],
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
                   sp.guardian_name, sp.guardian_phone, sp.date_of_birth, sp.admitted_at, sp.released_at,
                   u.status AS account_status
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

function api_validate_date_of_birth($value, bool $required = true): ?string {
    $date = trim((string) ($value ?? ''));
    if ($date === '') {
        if ($required) api_error('STUDENT_DATE_OF_BIRTH_REQUIRED', 422);
        return null;
    }
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    $errors = DateTimeImmutable::getLastErrors();
    if (!$parsed || ($errors && ($errors['warning_count'] > 0 || $errors['error_count'] > 0)) ||
        $parsed->format('Y-m-d') !== $date ||
        $parsed > new DateTimeImmutable('today')) {
        api_error('INVALID_DATE_OF_BIRTH', 422);
    }
    return $date;
}

function api_ustad_rows(PDO $db, array $user, ?int $requestedAcademyId = null): array {
    $sql = "SELECT u.id AS user_id, ('U-' || printf('%06d',u.id)) AS ustad_id, u.display_name, u.email, u.phone, up.specialty, up.status,
                   u.status AS account_status
            FROM ustad_profiles up JOIN users u ON u.id = up.user_id";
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

function api_live_session_for_user(PDO $db, array $user, int $sessionId): array {
    $stmt = $db->prepare('SELECT * FROM live_sessions WHERE id = ? AND academy_id = ?');
    $stmt->execute([$sessionId, (int) $user['academy_id']]);
    $session = $stmt->fetch();
    if (!$session) api_error('LIVE_SESSION_NOT_FOUND', 404);
    if ($user['role'] === 'ustad' && $session['ustad_user_id'] !== null && (int) $session['ustad_user_id'] !== (int) $user['id']) api_error('FORBIDDEN', 403);
    return $session;
}

if (getenv('TADABBUR_ENTERPRISE_ENABLED') !== '1') {
    api_error('ENTERPRISE_API_DISABLED', 404);
}

$db = null;
$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

$routeFromQuery = $_GET['route'] ?? null;

if (is_string($routeFromQuery) && trim($routeFromQuery) !== '') {
    $path = trim($routeFromQuery, '/');
} else {
    $requestPath = (string) (
        parse_url(
            $_SERVER['REQUEST_URI'] ?? '/api/health',
            PHP_URL_PATH
        ) ?: '/api/health'
    );

    $path = preg_replace('#^/api(?:/|$)#', '', $requestPath) ?? '';
    $path = trim($path, '/');
}

$segments = $path === '' ? [] : explode('/', $path);
$body = null;

try {
    $db = api_db();
    if (($segments[0] ?? '') === 'hisab') { require __DIR__ . '/hisab_routes.php'; }

    if ($method === 'POST' && $path === 'webhooks/jitsi') {
        $secret=getenv('JITSI_WEBHOOK_SECRET')?:'';
        if($secret==='')api_error('JITSI_WEBHOOK_NOT_CONFIGURED',503);
        $rawBody=file_get_contents('php://input')?:'';
        $signature=(string)($_SERVER['HTTP_X_JITSI_SIGNATURE']??'');
        $expected=hash_hmac('sha256',$rawBody,$secret);
        if($signature===''||!hash_equals($expected,$signature))api_error('INVALID_JITSI_WEBHOOK_SIGNATURE',401);
        $event=json_decode($rawBody,true);
        if(!is_array($event))api_error('INVALID_JITSI_WEBHOOK_BODY',400);
        $room=trim((string)($event['roomName']??''));
        $studentId=(int)($event['userId']??0);
        $eventType=(string)($event['eventType']??'');
        $providerEventId=trim((string)($event['eventId']??''));
        $eventAtRaw=trim((string)($event['eventAt']??''));
        if($room===''||$studentId<=0||$providerEventId===''||strlen($providerEventId)>160||!in_array($eventType,['participant_joined','participant_left'],true))api_error('INVALID_JITSI_WEBHOOK_EVENT',422);
        try{$eventAt=$eventAtRaw!==''?(new DateTimeImmutable($eventAtRaw))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\\TH:i:s\\Z'):api_now();}
        catch(Throwable $e){api_error('INVALID_JITSI_WEBHOOK_TIMESTAMP',422);}
        $lookup=$db->prepare("SELECT s.id AS session_id,s.academy_id,s.starts_at,s.ends_at,u.id AS student_id FROM live_sessions s JOIN users u ON u.id=? AND u.academy_id=s.academy_id AND u.role='student' AND u.status='approved' WHERE s.room_name=?");
        $lookup->execute([$studentId,$room]);
        $session=$lookup->fetch();
        if(!$session)api_error('JITSI_WEBHOOK_SESSION_OR_STUDENT_NOT_FOUND',404);
        $sessionId=(int)$session['session_id'];$academyId=(int)$session['academy_id'];
        $eventTimestamp=(new DateTimeImmutable($eventAt))->getTimestamp();$sessionStart=(new DateTimeImmutable($session['starts_at'],new DateTimeZone('UTC')))->getTimestamp();$sessionEnd=(new DateTimeImmutable($session['ends_at'],new DateTimeZone('UTC')))->getTimestamp();if($eventTimestamp<$sessionStart-1800||$eventTimestamp>$sessionEnd+900)api_error('JITSI_WEBHOOK_EVENT_OUTSIDE_SESSION',409);
        $duplicate=$db->prepare('SELECT id FROM live_attendance_events WHERE provider_event_id=?');$duplicate->execute([$providerEventId]);if($duplicate->fetchColumn())api_json_response(['ok'=>true,'trusted'=>true,'duplicate'=>true]);
        $existing=$db->prepare('SELECT id,joined_at,duration_seconds FROM live_attendance WHERE session_id=? AND student_user_id=?');
        $existing->execute([$sessionId,$studentId]);$row=$existing->fetch();
        if($eventType==='participant_joined'){
            if($row){
                $attendanceId=(int)$row['id'];
                $db->prepare("UPDATE live_attendance SET source='jitsi',status='pending',joined_at=?,left_at=NULL,updated_at=? WHERE id=?")
                    ->execute([$eventAt,api_now(),$attendanceId]);
            }else{
                $db->prepare("INSERT INTO live_attendance(academy_id,session_id,student_user_id,source,status,checkin_at,joined_at,created_at,updated_at) VALUES(?,?,?,'jitsi','pending',?,?,?,?)")
                    ->execute([$academyId,$sessionId,$studentId,$eventAt,$eventAt,api_now(),api_now()]);
                $attendanceId=(int)$db->lastInsertId();
            }
            $db->prepare('INSERT INTO live_attendance_events(attendance_id,event_type,event_at,metadata_json,provider_event_id) VALUES(?,?,?,?,?)')
                ->execute([$attendanceId,'jitsi_server_participant_joined',$eventAt,json_encode(['trustedWebhook'=>true],JSON_UNESCAPED_SLASHES),$providerEventId]);
        }else{
            if(!$row||empty($row['joined_at']))api_error('JITSI_JOIN_EVENT_NOT_FOUND',409);
            $attendanceId=(int)$row['id'];
            $seconds=max(0,(new DateTimeImmutable($eventAt))->getTimestamp()-(new DateTimeImmutable($row['joined_at'],new DateTimeZone('UTC')))->getTimestamp());
            $total=(int)($row['duration_seconds']??0)+$seconds;
            $minStmt=$db->prepare('SELECT minimum_attendance_minutes FROM academy_live_settings WHERE academy_id=?');
            $minStmt->execute([$academyId]);$minimum=max(1,(int)($minStmt->fetchColumn()?:15));
            $status=$total >= $minimum*60 ? 'verified' : 'pending';
            $db->prepare('UPDATE live_attendance SET left_at=?,duration_seconds=?,status=?,verified_at=?,verification_note=?,updated_at=? WHERE id=?')
                ->execute([$eventAt,$total,$status,$status==='verified'?$eventAt:null,$status==='verified'?'Verified by signed Jitsi server webhook':null,api_now(),$attendanceId]);
            $db->prepare('INSERT INTO live_attendance_events(attendance_id,event_type,event_at,metadata_json,provider_event_id) VALUES(?,?,?,?,?)')
                ->execute([$attendanceId,'jitsi_server_participant_left',$eventAt,json_encode(['trustedWebhook'=>true,'sessionSeconds'=>$seconds,'totalSeconds'=>$total],JSON_UNESCAPED_SLASHES),$providerEventId]);
        }
        api_json_response(['ok'=>true,'trusted'=>true,'attendanceId'=>$attendanceId,'eventType'=>$eventType]);
    }

    if ($method === 'GET' && $path === 'health') {
        api_json_response(['ok' => true, 'service' => 'tadabbur-academy-api', 'database' => 'sqlite']);
    }

    if ($method === 'POST' && $path === 'auth/change-password') {
        api_require_csrf();
        $user = api_current_user($db, true);
        $body = api_request_json();
        $currentPassword = (string) ($body['currentPassword'] ?? '');
        $newPassword = (string) ($body['newPassword'] ?? '');
        $minimumLength = $user['role'] === 'vartex_admin' ? 8 : 6;
        if (!password_verify($currentPassword, (string) $user['password_hash'])) {
            api_error('CURRENT_PASSWORD_INVALID', 403);
        }
        if (api_text_length($newPassword) < $minimumLength || api_text_length($newPassword) > 128) {
            api_error('PASSWORD_TOO_SHORT', 422, ['minimumLength' => $minimumLength]);
        }
        $db->prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?')
            ->execute([password_hash($newPassword, PASSWORD_DEFAULT), (int) $user['id']]);
        api_audit($db, $user['academy_id'] !== null ? (int) $user['academy_id'] : null, (int) $user['id'], 'auth.password_changed', 'user', (string) $user['id'], ['forced' => !empty($user['must_change_password'])]);
        api_json_response(['ok' => true, 'mustChangePassword' => false]);
    }

    if ($method === 'GET' && $path === 'csrf') {
        api_json_response(['ok' => true, 'csrfToken' => api_csrf_token()]);
    }

    if ($method === 'GET' && $path === 'auth/me') {
        $userId = (int) ($_SESSION['user_id'] ?? 0);
        if ($userId <= 0) {
            api_json_response(['ok' => true, 'authenticated' => false, 'csrfToken' => api_csrf_token()]);
        }
        $user = api_current_user($db, true);
        api_json_response([
            'ok' => true,
            'authenticated' => true,
            'user' => api_public_user($user),
            'csrfToken' => api_csrf_token(),
        ]);
    }

    if ($method === 'GET' && $path === 'academy/branding') {
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad', 'student']);
        $academy = api_get_academy($db, (int) $user['academy_id']);
        api_json_response([
            'ok' => true,
            'branding' => [
                'name' => $academy['name'],
                'code' => $academy['code'],
                'brandColor' => $academy['brand_color'],
                'logoUrl' => $academy['logo_url'],
            ],
        ]);
    }

    if ($method === 'PATCH' && $path === 'academy/branding') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $body = api_request_json();
        $name = trim((string) ($body['name'] ?? ''));
        $brandColor = strtoupper(trim((string) ($body['brandColor'] ?? '')));
        $logoUrl = trim((string) ($body['logoUrl'] ?? ''));
        if ($name === '' || api_text_length($name) > 150) api_error('INVALID_ACADEMY_NAME', 422);
        if (!preg_match('/^#[0-9A-F]{6}$/', $brandColor)) api_error('INVALID_BRAND_COLOR', 422);
        if ($logoUrl !== '') {
            $parts = parse_url($logoUrl);
            if (!filter_var($logoUrl, FILTER_VALIDATE_URL) || !is_array($parts) ||
                strtolower((string) ($parts['scheme'] ?? '')) !== 'https' ||
                empty($parts['host']) || isset($parts['user']) || isset($parts['pass']) ||
                strlen($logoUrl) > 1000) {
                api_error('INVALID_ACADEMY_LOGO_URL', 422);
            }
        }
        $db->prepare('UPDATE academies SET name = ?, brand_color = ?, logo_url = ? WHERE id = ?')
            ->execute([$name, $brandColor, $logoUrl !== '' ? $logoUrl : null, (int) $user['academy_id']]);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'academy.branding_updated', 'academy', (string) $user['academy_id'], [
            'name' => $name, 'brandColor' => $brandColor, 'logoConfigured' => $logoUrl !== '',
        ]);
        api_json_response(['ok' => true, 'branding' => [
            'name' => $name, 'code' => $user['academy_code'], 'brandColor' => $brandColor, 'logoUrl' => $logoUrl ?: null,
        ]]);
    }

    if ($method === 'POST' && $path === 'auth/register') {
        api_require_csrf();
        $body = api_request_json();
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $displayName = trim((string) ($body['displayName'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        $role = (string) ($body['role'] ?? '');
        $phone = api_normalize_phone(isset($body['phone']) ? (string) $body['phone'] : null);

        if ($email !== '' && (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190)) {
            api_error('INVALID_EMAIL', 422);
        }
        $email = $email !== '' ? $email : null;
        if ($email === null && $phone === null) {
            api_error('EMAIL_OR_PHONE_REQUIRED', 422);
        }
        if ($role === 'vartex_admin') {
            api_error('INVALID_REGISTRATION_ROLE', 422);
        }
        if ($displayName === '' || api_text_length($displayName) > 120) {
            api_error('INVALID_DISPLAY_NAME', 422);
        }
        if (strlen($password) < 6 || strlen($password) > 200) {
            api_error('PASSWORD_POLICY_FAILED', 422, ['minimumLength' => 6]);
        }
        if (!in_array($role, ['student', 'ustad', 'principal'], true)) {
            api_error('INVALID_REGISTRATION_ROLE', 422);
        }

        $dateOfBirth = $role === 'student'
            ? api_validate_date_of_birth($body['dateOfBirth'] ?? null, true)
            : null;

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

        $duplicate = $db->prepare("SELECT id FROM users
            WHERE (? IS NOT NULL AND lower(email) = lower(?) AND (? <> 'student' OR role <> 'student'))
               OR (? IS NOT NULL AND role <> 'student' AND phone = ?)
            LIMIT 1");
        $duplicate->execute([$email, $email, $role, $phone, $phone]);
        if ($duplicate->fetchColumn()) {
            $db->rollBack();
            api_error('EMAIL_OR_PHONE_ALREADY_REGISTERED', 409);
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
                'INSERT INTO student_profiles(user_id, status, guardian_name, guardian_phone, date_of_birth) VALUES(?,?,?,?,?)'
            )->execute([
                $userId,
                'pending',
                trim((string) ($body['guardianName'] ?? '')) ?: null,
                api_normalize_phone(isset($body['guardianPhone']) ? (string) $body['guardianPhone'] : null),
                $dateOfBirth,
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
        $identifier = trim((string) ($body['identifier'] ?? $body['email'] ?? ''));
        $studentId = trim((string) ($body['studentId'] ?? ''));
        $requestedRole = trim((string) ($body['role'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        if ($requestedRole !== '' && !in_array($requestedRole, ['student', 'principal', 'ustad', 'vartex_admin'], true)) {
            api_error('INVALID_LOGIN_ROLE', 422);
        }
        if ($requestedRole === 'student' && $studentId === '') {
            api_error('STUDENT_ID_REQUIRED', 422);
        }
        if (in_array($requestedRole, ['principal', 'ustad', 'vartex_admin'], true) && $studentId !== '') {
            api_error('STUDENT_ID_NOT_ALLOWED_FOR_ROLE', 422);
        }
        if ($identifier === '' || $password === '') {
            api_error('INVALID_CREDENTIALS', 422);
        }
        $isEmail = filter_var($identifier, FILTER_VALIDATE_EMAIL) !== false;
        if ($isEmail) {
            $identifier = strtolower($identifier);
        } else {
            $phoneIdentifier = api_normalize_phone($identifier);
            if ($phoneIdentifier === null) api_error('INVALID_CREDENTIALS', 422);
            $identifier = $phoneIdentifier;
        }

        if ($studentId !== '') {
            if ($requestedRole !== '' && $requestedRole !== 'student') {
                api_error('LOGIN_ROLE_MISMATCH', 422);
            }
            // Student accounts must always be identified by their academy-assigned Student ID (Roll No)
            // plus their own registered email or shared guardian mobile number.
            $lookupSql = 'SELECT u.*, a.name AS academy_name, a.code AS academy_code, a.status AS academy_status,
                                  a.brand_color AS academy_brand_color, a.logo_url AS academy_logo_url
                          FROM student_profiles sp
                          JOIN users u ON u.id = sp.user_id
                          LEFT JOIN academies a ON a.id = u.academy_id
                          WHERE sp.roll = ? AND u.role = ? AND ' . ($isEmail ? 'lower(u.email) = ?' : 'u.phone = ?') . ' AND a.code = ?';
            $lookupParams = [$studentId, 'student', $identifier, strtoupper(trim((string) ($body['academyCode'] ?? '')))];
            $rateIdentifier = 'student:' . $studentId . ':' . $identifier;
        } else {
            if ($requestedRole === 'student') {
                api_error('STUDENT_ID_REQUIRED', 422);
            }
            // Staff and Vartex Admin use contact-only login, restricted to the selected role when supplied.
            $lookupSql = 'SELECT u.*, a.name AS academy_name, a.code AS academy_code, a.status AS academy_status
                          FROM users u LEFT JOIN academies a ON a.id = u.academy_id
                          WHERE ' . ($isEmail ? 'lower(u.email) = ?' : 'u.phone = ?');
            $lookupParams = [$identifier];
            if ($requestedRole !== '') {
                if ($requestedRole === 'vartex_admin' && !$isEmail) {
                    api_error('ADMIN_EMAIL_REQUIRED', 422);
                }
                $lookupSql .= ' AND u.role = ?';
                $lookupParams[] = $requestedRole;
            } else {
                $lookupSql .= $isEmail
                    ? ' AND u.role IN (\'principal\',\'ustad\',\'vartex_admin\')'
                    : ' AND u.role IN (\'principal\',\'ustad\')';
            }
            $rateIdentifier = $identifier;
        }
        api_rate_limit($db, $rateIdentifier);
        $stmt = $db->prepare($lookupSql);
        $stmt->execute($lookupParams);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            api_record_login_result($db, $rateIdentifier, false);
            api_error('INVALID_CREDENTIALS', 401);
        }
        if ($user['role'] !== 'vartex_admin') {
            $requestedAcademyCode = strtoupper(trim((string) ($body['academyCode'] ?? '')));
            $accountAcademyCode = strtoupper((string) ($user['academy_code'] ?? ''));
            if ($requestedAcademyCode === '' || $accountAcademyCode === '' ||
                !hash_equals($accountAcademyCode, $requestedAcademyCode)) {
                api_record_login_result($db, $rateIdentifier, false);
                api_error('ACADEMY_CONTEXT_MISMATCH', 403);
            }
        }
        if ($user['status'] !== 'approved') {
            api_record_login_result($db, $rateIdentifier, false);
            api_error('ACCOUNT_NOT_APPROVED', 403, ['status' => $user['status']]);
        }
        if ($user['role'] !== 'vartex_admin' && $user['academy_status'] !== 'approved') {
            api_record_login_result($db, $rateIdentifier, false);
            api_error('ACADEMY_NOT_APPROVED', 403);
        }
        if ($user['role'] === 'student') {
            $assignmentCheck = $db->prepare(
                'SELECT sp.ustad_user_id, assigned.status AS ustad_account_status, up.status AS ustad_profile_status
                 FROM student_profiles sp
                 LEFT JOIN users assigned ON assigned.id = sp.ustad_user_id AND assigned.academy_id = ?
                 LEFT JOIN ustad_profiles up ON up.user_id = assigned.id
                 WHERE sp.user_id = ? AND sp.status = \'active\''
            );
            $assignmentCheck->execute([(int) $user['academy_id'], (int) $user['id']]);
            $assignment = $assignmentCheck->fetch(PDO::FETCH_ASSOC);
            if (!$assignment || !(int) ($assignment['ustad_user_id'] ?? 0)) {
                api_record_login_result($db, $rateIdentifier, false);
                api_error('STUDENT_USTAD_UNASSIGNED', 403);
            }
            if ($assignment['ustad_account_status'] !== 'approved' || $assignment['ustad_profile_status'] !== 'active') {
                api_record_login_result($db, $rateIdentifier, false);
                api_error('STUDENT_USTAD_UNAVAILABLE', 403);
            }
        }
        api_record_login_result($db, $rateIdentifier, true);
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
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8 || strlen($password) > 200 || $name === '') {
            api_error('INVALID_ADMIN_DETAILS', 422, ['minimumLength' => 8]);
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

    if ($method === 'GET' && $path === 'admin/academies') {
        $user = api_current_user($db);
        api_require_role($user, ['vartex_admin']);
        $stmt = $db->query(
            "SELECT a.id, a.name, a.code, a.status, a.created_at, a.brand_color, a.logo_url,
                    COUNT(u.id) AS user_count
             FROM academies a
             LEFT JOIN users u ON u.academy_id = a.id
             GROUP BY a.id
             ORDER BY a.created_at DESC, a.id DESC"
        );
        api_json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'GET' && $path === 'storage/summary') {
        $user=api_current_user($db);api_require_role($user,['principal']);
        $stmt=$db->prepare("SELECT COUNT(*) AS active_files,COALESCE(SUM(size_bytes),0) AS active_bytes,MIN(expires_at) AS next_expiry FROM audio_files WHERE academy_id=? AND deleted_at IS NULL");
        $stmt->execute([(int)$user['academy_id']]);$audio=$stmt->fetch();
        $drive=$db->prepare('SELECT connected_email,connected_at FROM academy_drive_credentials WHERE academy_id=?');$drive->execute([(int)$user['academy_id']]);$gdrive=$drive->fetch();
        api_json_response(['ok'=>true,'storage'=>['active_files'=>(int)$audio['active_files'],'active_mb'=>round((int)$audio['active_bytes']/1048576,2),'retention_hours'=>48,'next_expiry'=>$audio['next_expiry'],'drive_connected'=>(bool)$gdrive,'drive_email'=>$gdrive['connected_email']??null,'drive_connected_at'=>$gdrive['connected_at']??null]]);
    }

    if ($method === 'GET' && $path === 'admin/overview') {
        $user=api_current_user($db);api_require_role($user,['vartex_admin']);
        $academies=(int)$db->query('SELECT COUNT(*) FROM academies')->fetchColumn();
        $approved=(int)$db->query("SELECT COUNT(*) FROM academies WHERE status='approved'")->fetchColumn();
        $users=(int)$db->query("SELECT COUNT(*) FROM users WHERE role<>'vartex_admin'")->fetchColumn();
        $audioBytes=(int)$db->query('SELECT COALESCE(SUM(size_bytes),0) FROM audio_files WHERE deleted_at IS NULL')->fetchColumn();
        api_json_response(['ok'=>true,'overview'=>['academies'=>$academies,'approved_academies'=>$approved,'users'=>$users,'audio_mb'=>round($audioBytes/1048576,2)]]);
    }

    if ($method === 'POST' && $path === 'admin/academies') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['vartex_admin']);
        $body = api_request_json();
        $name = trim((string) ($body['name'] ?? ''));
        if ($name === '' || api_text_length($name) > 150) {
            api_error('INVALID_ACADEMY_NAME', 422);
        }
        $code = strtoupper(substr(api_slug($name), 0, 24)) . '-' . strtoupper(bin2hex(random_bytes(3)));
        $roomSlug = bin2hex(random_bytes(24));
        $now = api_now();
        $stmt = $db->prepare(
            'INSERT INTO academies(name, code, status, room_slug, created_at) VALUES(?,?,?,?,?)'
        );
        $stmt->execute([$name, $code, 'pending', $roomSlug, $now]);
        $academyId = (int) $db->lastInsertId();
        api_audit($db, $academyId, (int) $user['id'], 'academy.created', 'academy', (string) $academyId, [
            'academyCode' => $code,
            'name' => $name,
        ]);
        api_json_response([
            'ok' => true,
            'academy' => ['id' => $academyId, 'name' => $name, 'code' => $code, 'status' => 'pending'],
            'link' => '/?academy=' . rawurlencode($code),
        ], 201);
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
            'configured' => api_drive_configured(),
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

    if ($method === 'POST' && $path === 'contact-change-requests') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['student', 'ustad']);
        $body = api_request_json();
        $requestedEmail = strtolower(trim((string) ($body['email'] ?? '')));
        $requestedPhone = api_normalize_phone(isset($body['phone']) ? (string) $body['phone'] : null);
        // Empty inputs retain the existing contact; removal is not allowed through this workflow.
        $email = $requestedEmail !== '' ? $requestedEmail : ($user['email'] ?: null);
        $phone = $requestedPhone !== null ? $requestedPhone : ($user['phone'] ?: null);
        $applicantType = (string) ($body['applicantType'] ?? ($user['role'] === 'student' ? 'student' : 'ustad'));
        $applicantName = trim((string) ($body['applicantName'] ?? ''));
        if (!in_array($applicantType, ['student','guardian','ustad'], true) ||
            ($user['role'] === 'ustad' && $applicantType !== 'ustad') ||
            ($user['role'] === 'student' && !in_array($applicantType, ['student','guardian'], true))) {
            api_error('INVALID_APPLICANT_TYPE', 422);
        }
        if ($applicantType === 'guardian' && $applicantName === '') api_error('GUARDIAN_NAME_REQUIRED', 422);
        if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) api_error('INVALID_EMAIL', 422);
        if ($email === null && $phone === null) api_error('CONTACT_REQUIRED', 422);
        if ($email === ($user['email'] ?: null) && $phone === ($user['phone'] ?: null)) api_error('CONTACT_UNCHANGED', 422);
        if ($email !== null) {
            $check = $db->prepare("SELECT id FROM users WHERE lower(email)=lower(?) AND id<>? AND (? <> 'student' OR role <> 'student')");
            $check->execute([$email, (int) $user['id'], (string) $user['role']]);
            if ($check->fetchColumn()) api_error('EMAIL_ALREADY_IN_USE', 409);
        }
        if ($user['role'] === 'ustad' && $phone !== null) {
            $check = $db->prepare("SELECT id FROM users WHERE phone=? AND id<>? AND role<>'student'");
            $check->execute([$phone, (int) $user['id']]);
            if ($check->fetchColumn()) api_error('PHONE_ALREADY_IN_USE', 409);
        }
        $pending = $db->prepare("SELECT id FROM contact_change_requests WHERE user_id=? AND status='pending'");
        $pending->execute([(int) $user['id']]);
        if ($pending->fetchColumn()) api_error('CONTACT_CHANGE_ALREADY_PENDING', 409);
        $db->prepare('INSERT INTO contact_change_requests(academy_id,user_id,submitted_by,applicant_type,applicant_name,requested_email,requested_phone,status,requested_at) VALUES(?,?,?,?,?,?,?,\'pending\',?)')
            ->execute([(int) $user['academy_id'], (int) $user['id'], (int) $user['id'], $applicantType, $applicantName ?: null, $email, $phone, api_now()]);
        $requestId = (int) $db->lastInsertId();
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'contact_change.submitted', 'contact_change_request', (string) $requestId, ['applicantType'=>$applicantType]);
        api_json_response(['ok'=>true,'requestId'=>$requestId,'status'=>'pending'], 201);
    }

    if ($method === 'GET' && $path === 'contact-change-requests') {
        $user = api_current_user($db);
        if ($user['role'] === 'principal') {
            $stmt = $db->prepare("SELECT r.*,u.display_name,u.role AS account_role,u.email AS current_email,u.phone AS current_phone
                FROM contact_change_requests r JOIN users u ON u.id=r.user_id
                WHERE r.academy_id=? AND r.status='pending' ORDER BY r.requested_at");
            $stmt->execute([(int) $user['academy_id']]);
        } elseif (in_array($user['role'], ['student','ustad'], true)) {
            $stmt = $db->prepare('SELECT * FROM contact_change_requests WHERE user_id=? ORDER BY requested_at DESC LIMIT 10');
            $stmt->execute([(int) $user['id']]);
        } else {
            api_error('FORBIDDEN', 403);
        }
        api_json_response(['ok'=>true,'items'=>$stmt->fetchAll()]);
    }

    if ($method === 'POST' && count($segments) === 2 && $segments[0] === 'contact-change-requests' && ctype_digit($segments[1])) {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $body = api_request_json();
        $decision = (string) ($body['decision'] ?? '');
        if (!in_array($decision, ['approve','reject'], true)) api_error('INVALID_DECISION', 422);
        $stmt = $db->prepare('SELECT r.*,u.role AS account_role FROM contact_change_requests r JOIN users u ON u.id=r.user_id WHERE r.id=? AND r.academy_id=?');
        $stmt->execute([(int) $segments[1], (int) $user['academy_id']]);
        $request = $stmt->fetch();
        if (!$request || $request['status'] !== 'pending') api_error('CONTACT_CHANGE_NOT_FOUND_OR_DECIDED', 404);
        $db->beginTransaction();
        $now = api_now();
        if ($decision === 'approve') {
            $email = $request['requested_email'];
            $phone = $request['requested_phone'];
            if ($email !== null) {
                $check = $db->prepare("SELECT id FROM users WHERE lower(email)=lower(?) AND id<>? AND (? <> 'student' OR role <> 'student')");
                $check->execute([$email, (int) $request['user_id'], (string) $request['account_role']]);
                if ($check->fetchColumn()) { $db->rollBack(); api_error('EMAIL_ALREADY_IN_USE', 409); }
            }
            if ($request['account_role'] !== 'student' && $phone !== null) {
                $check = $db->prepare("SELECT id FROM users WHERE phone=? AND id<>? AND role<>'student'");
                $check->execute([$phone, (int) $request['user_id']]);
                if ($check->fetchColumn()) { $db->rollBack(); api_error('PHONE_ALREADY_IN_USE', 409); }
            }
            $db->prepare('UPDATE users SET email=?,phone=? WHERE id=?')->execute([$email,$phone,(int)$request['user_id']]);
            if ($request['applicant_type'] === 'guardian') {
                // Guardian uses the Student login to identify the correct learner, but the
                // approved contact belongs to the guardian profile as well as the login.
                $db->prepare('UPDATE student_profiles SET guardian_name=?,guardian_phone=? WHERE user_id=?')
                    ->execute([$request['applicant_name'], $phone, (int)$request['user_id']]);
            }
        }
        $newStatus = $decision === 'approve' ? 'approved' : 'rejected';
        $db->prepare('UPDATE contact_change_requests SET status=?,decided_at=?,decided_by=?,decision_note=? WHERE id=?')
            ->execute([$newStatus,$now,(int)$user['id'],trim((string)($body['note']??''))?:null,(int)$request['id']]);
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'contact_change.'.$newStatus,'user',(string)$request['user_id'],[
            'requestId'=>(int)$request['id'],'applicantType'=>$request['applicant_type'],'applicantName'=>$request['applicant_name'],'submittedBy'=>(int)$request['submitted_by']
        ]);
        $db->commit();
        api_json_response(['ok'=>true,'requestId'=>(int)$request['id'],'status'=>$newStatus]);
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

        $assignedUstadId = null;
        if ($decision === 'approve' && $request['requested_role'] === 'student') {
            $assignedUstadId = (int) ($body['ustadUserId'] ?? 0);
            if ($assignedUstadId <= 0) api_error('STUDENT_USTAD_REQUIRED', 422);
            $ustadCheck = $db->prepare(
                "SELECT COUNT(*) FROM users u JOIN ustad_profiles p ON p.user_id = u.id
                 WHERE u.id = ? AND u.academy_id = ? AND u.role = 'ustad'
                   AND u.status = 'approved' AND p.status = 'active'"
            );
            $ustadCheck->execute([$assignedUstadId, (int) $user['academy_id']]);
            if ((int) $ustadCheck->fetchColumn() !== 1) api_error('USTAD_NOT_AVAILABLE', 422);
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
            $db->prepare('UPDATE student_profiles SET status = ?, admitted_at = ?, ustad_user_id = ? WHERE user_id = ?')
                ->execute([
                    $decision === 'approve' ? 'active' : 'pending',
                    $decision === 'approve' ? $now : null,
                    $decision === 'approve' ? $assignedUstadId : null,
                    (int) $request['user_id'],
                ]);
            if ($decision === 'approve') {
                $db->prepare(
                    'INSERT INTO student_assignments(academy_id,student_user_id,ustad_user_id,level,assigned_by,started_at)
                     VALUES(?,?,?,?,?,?)'
                )->execute([
                    (int) $request['academy_id'], (int) $request['user_id'], $assignedUstadId,
                    null, (int) $user['id'], $now,
                ]);
            }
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
            ['role' => $request['requested_role'], 'approvalId' => (int) $request['id'], 'ustadUserId' => $assignedUstadId]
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

    if ($method === 'POST' && $path === 'student-credentials/import') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'vartex_admin']);
        $rosterRole = strtolower(trim((string)($_POST['rosterRole'] ?? 'student')));
        if (!in_array($rosterRole, ['student','ustad'], true)) api_error('INVALID_ROSTER_ROLE', 422);

        if ($user['role'] === 'principal') {
            $academyId = (int)$user['academy_id'];
        } else {
            $academyCode = strtoupper(trim((string)($_POST['academyCode'] ?? '')));
            if ($academyCode === '') api_error('ACADEMY_CODE_REQUIRED', 422);
            $academyLookup = $db->prepare("SELECT id FROM academies WHERE code=? AND status='approved'");
            $academyLookup->execute([$academyCode]);
            $academyId = (int)$academyLookup->fetchColumn();
            if ($academyId <= 0) api_error('ACADEMY_NOT_FOUND_OR_NOT_APPROVED', 404);
        }
        $academy = api_get_academy($db, $academyId);
        if (!isset($_FILES['file'])) api_error('ROSTER_FILE_REQUIRED', 422);
        try {
            $parsed = api_parse_roster_upload($_FILES['file']);
        } catch (Throwable $e) {
            $reason = $e->getMessage();
            if ($reason === 'XLSX_IMPORT_UNAVAILABLE') api_error('XLSX_IMPORT_UNAVAILABLE', 503);
            api_error('INVALID_ROSTER_FILE', 422, ['reason' => $reason]);
        }

        $headerAliases = [
            'student_id' => ['student_id','studentid','student_id_roll','roll','roll_no','roll_number'],
            'full_name' => ['full_name','fullname','name','student_name','ustad_name','display_name'],
            'email' => ['email','email_address'],
            'mobile' => ['mobile','phone','mobile_no','mobile_number','phone_number'],
            'guardian_name' => ['guardian_name','guardian'],
            'guardian_mobile' => ['guardian_mobile','guardian_phone','guardian_mobile_no'],
            'level' => ['level','class','student_level'],
            'specialty' => ['specialty','subject','expertise'],
        ];
        $normalizedRows = [];
        foreach ($parsed['rows'] as $row) {
            $normalized = [];
            foreach ($row as $header => $value) {
                $key = strtolower(trim((string)$header));
                $key = trim(preg_replace('/[^a-z0-9]+/', '_', $key) ?? $key, '_');
                foreach ($headerAliases as $field => $aliases) {
                    if (in_array($key, $aliases, true)) { $normalized[$field] = trim((string)$value); break; }
                }
            }
            $normalizedRows[] = $normalized;
        }
        if (count($normalizedRows) > 100) api_error('ROSTER_ROW_LIMIT_EXCEEDED', 422);

        $createdItems = [];
        $credentials = [];
        $errors = [];
        foreach ($normalizedRows as $index => $row) {
            $rowNumber = $index + 2;
            try {
                $name = trim((string)($row['full_name'] ?? ''));
                if ($name === '' || api_text_length($name) > 120) throw new RuntimeException('INVALID_NAME');
                $emailRaw = trim((string)($row['email'] ?? ''));
                $email = $emailRaw !== '' ? strtolower($emailRaw) : null;
                if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('INVALID_EMAIL');
                $phoneRaw = trim((string)($row['mobile'] ?? ''));
                $phone = $phoneRaw !== '' ? (preg_replace('/[^0-9+]/', '', $phoneRaw) ?? '') : null;
                if ($phoneRaw !== '' && ($phone === '' || !preg_match('/^\\+?[0-9]{7,15}$/', $phone))) throw new RuntimeException('INVALID_MOBILE');
                if ($email === null && $phone === null) throw new RuntimeException('EMAIL_OR_MOBILE_REQUIRED');

                $duplicate = $db->prepare("SELECT id FROM users
                    WHERE (? IS NOT NULL AND lower(email)=lower(?) AND (? <> 'student' OR role <> 'student'))
                       OR (? IS NOT NULL AND role <> 'student' AND phone=?)
                    LIMIT 1");
                $duplicate->execute([$email,$email,$rosterRole,$phone,$phone]);
                if ($duplicate->fetchColumn()) throw new RuntimeException('EMAIL_OR_MOBILE_ALREADY_IN_USE');

                $studentId = '';
                $level = null;
                $guardianName = null;
                $guardianPhone = null;
                $specialty = null;
                if ($rosterRole === 'student') {
                    $studentId = trim((string)($row['student_id'] ?? ''));
                    if ($studentId !== '' && api_text_length($studentId) > 50) throw new RuntimeException('INVALID_STUDENT_ID');
                    $levelRaw = strtolower(trim((string)($row['level'] ?? '')));
                    $level = $levelRaw !== '' ? $levelRaw : null;
                    if ($level !== null && !in_array($level, ['primary','mid','pro'], true)) throw new RuntimeException('INVALID_STUDENT_LEVEL');
                    $guardianName = trim((string)($row['guardian_name'] ?? '')) ?: null;
                    if ($guardianName !== null && api_text_length($guardianName) > 120) throw new RuntimeException('INVALID_GUARDIAN_NAME');
                    $guardianPhoneRaw = trim((string)($row['guardian_mobile'] ?? ''));
                    $guardianPhone = $guardianPhoneRaw !== '' ? (preg_replace('/[^0-9+]/', '', $guardianPhoneRaw) ?? '') : null;
                    if ($guardianPhoneRaw !== '' && ($guardianPhone === '' || !preg_match('/^\\+?[0-9]{7,15}$/', $guardianPhone))) throw new RuntimeException('INVALID_GUARDIAN_MOBILE');
                    if ($studentId !== '') {
                        $rollCheck = $db->prepare('SELECT 1 FROM student_profiles sp JOIN users u ON u.id=sp.user_id WHERE u.academy_id=? AND sp.roll=? LIMIT 1');
                        $rollCheck->execute([$academyId,$studentId]);
                        if ($rollCheck->fetchColumn()) throw new RuntimeException('STUDENT_ID_ALREADY_EXISTS');
                    }
                } else {
                    $specialty = trim((string)($row['specialty'] ?? '')) ?: null;
                    if ($specialty !== null && api_text_length($specialty) > 120) throw new RuntimeException('INVALID_SPECIALTY');
                }

                $db->beginTransaction();
                $temporaryPassword = api_generate_temporary_password(12);
                $now = api_now();
                $insertUser = $db->prepare("INSERT INTO users(academy_id,email,phone,display_name,password_hash,role,status,created_at,must_change_password)
                    VALUES(?,?,?,?,?,?, 'pending', ?,1)");
                $insertUser->execute([$academyId,$email,$phone,$name,password_hash($temporaryPassword,PASSWORD_DEFAULT),$rosterRole,$now]);
                $userId = (int)$db->lastInsertId();

                if ($rosterRole === 'student') {
                    if ($studentId === '') $studentId = (string)$academy['code'] . '-S-' . str_pad((string)$userId, 6, '0', STR_PAD_LEFT);
                    $db->prepare("INSERT INTO student_profiles(user_id,roll,level,status,guardian_name,guardian_phone)
                        VALUES(?,?,?,'pending',?,?)")->execute([$userId,$studentId,$level,$guardianName,$guardianPhone]);
                    $loginId = $studentId;
                } else {
                    $db->prepare("INSERT INTO ustad_profiles(user_id,specialty,status) VALUES(?,?,'pending')")
                        ->execute([$userId,$specialty]);
                    $loginId = 'U-' . str_pad((string)$userId, 6, '0', STR_PAD_LEFT);
                }

                $db->prepare("INSERT INTO approval_requests(academy_id,user_id,requested_role,status,requested_at)
                    VALUES(?,?,?,'pending',?)")->execute([$academyId,$userId,$rosterRole,$now]);
                api_audit($db,$academyId,(int)$user['id'],'roster.imported','user',(string)$userId,[
                    'role'=>$rosterRole,'rowNumber'=>$rowNumber,'loginId'=>$loginId,'mustChangePassword'=>true
                ]);
                $db->commit();

                $createdItems[] = ['rowNumber'=>$rowNumber,'userId'=>$userId,'role'=>$rosterRole,'name'=>$name,'loginId'=>$loginId,'status'=>'pending'];
                $credentials[] = ['rowNumber'=>$rowNumber,'role'=>$rosterRole,'name'=>$name,'loginId'=>$loginId,'email'=>$email,'mobile'=>$phone,'temporaryPassword'=>$temporaryPassword];
            } catch (Throwable $e) {
                if ($db->inTransaction()) $db->rollBack();
                $errors[] = ['rowNumber'=>$rowNumber,'name'=>trim((string)($row['full_name']??'')),'error'=>$e->getMessage()];
            }
        }

        api_json_response([
            'ok'=>true,
            'academyCode'=>$academy['code'],
            'role'=>$rosterRole,
            'created'=>count($createdItems),
            'failed'=>count($errors),
            'approvalRequired'=>true,
            'mustChangePassword'=>true,
            'credentialsShownOnce'=>true,
            'items'=>$createdItems,
            'credentials'=>$credentials,
            'errors'=>$errors,
        ]);
    }

    if ($method === 'GET' && $path === 'student-credentials') {
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'vartex_admin']);
        $sql = 'SELECT u.id AS user_id, u.display_name, u.email, u.phone,
                       u.status AS account_status, u.last_login,
                       sp.roll AS student_id, sp.level, sp.status AS student_status,
                       a.name AS academy_name, a.code AS academy_code
                FROM users u
                JOIN student_profiles sp ON sp.user_id = u.id
                JOIN academies a ON a.id = u.academy_id
                WHERE u.role = ?';
        $params = ['student'];
        if ($user['role'] === 'principal') {
            $sql .= ' AND u.academy_id = ?';
            $params[] = (int) $user['academy_id'];
        }
        $sql .= ' ORDER BY a.name, CASE WHEN sp.roll IS NULL THEN 1 ELSE 0 END, sp.roll, u.display_name';
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        api_json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST' && count($segments) === 3 && $segments[0] === 'student-credentials' && ctype_digit($segments[1]) && $segments[2] === 'reset-password') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'vartex_admin']);
        $studentUserId = (int) $segments[1];
        $stmt = $db->prepare(
            'SELECT u.id, u.academy_id, u.role, u.display_name, a.code AS academy_code
             FROM users u JOIN student_profiles sp ON sp.user_id = u.id
             JOIN academies a ON a.id = u.academy_id WHERE u.id = ?'
        );
        $stmt->execute([$studentUserId]);
        $student = $stmt->fetch();
        if (!$student || $student['role'] !== 'student') api_error('STUDENT_NOT_FOUND', 404);
        if ($user['role'] === 'principal' && (int) $student['academy_id'] !== (int) $user['academy_id']) {
            api_error('STUDENT_NOT_FOUND', 404);
        }
        $temporaryPassword = api_generate_temporary_password(12);
        $db->prepare('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?')
            ->execute([password_hash($temporaryPassword, PASSWORD_DEFAULT), $studentUserId]);
        api_audit(
            $db,
            (int) $student['academy_id'],
            (int) $user['id'],
            'student.password_reset',
            'student',
            (string) $studentUserId,
            ['academyCode' => $student['academy_code'], 'forceChangeOnNextLogin' => true]
        );
        api_json_response([
            'ok' => true,
            'studentUserId' => $studentUserId,
            'studentName' => $student['display_name'],
            'academyCode' => $student['academy_code'],
            'temporaryPassword' => $temporaryPassword,
            'mustChangePassword' => true,
            'shownOnce' => true,
        ]);
    }


    if ($method === 'POST' && $path === 'accounts') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal']);
        $body = api_request_json();
        $role = strtolower(trim((string)($body['role'] ?? 'student')));
        if (!in_array($role, ['student', 'ustad'], true)) api_error('INVALID_ACCOUNT_ROLE', 422);
        $name = trim((string)($body['displayName'] ?? ''));
        if ($name === '' || api_text_length($name) > 120) api_error('INVALID_DISPLAY_NAME', 422);
        $emailRaw = trim((string)($body['email'] ?? ''));
        $email = $emailRaw !== '' ? strtolower($emailRaw) : null;
        if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) api_error('INVALID_EMAIL', 422);
        $phoneRaw = trim((string)($body['phone'] ?? ''));
        $phone = $phoneRaw !== '' ? api_normalize_phone($phoneRaw) : null;
        if ($phoneRaw !== '' && ($phone === null || !preg_match('/^\\+?[0-9]{7,15}$/', $phone))) api_error('INVALID_MOBILE', 422);
        if ($email === null && $phone === null) api_error('EMAIL_OR_MOBILE_REQUIRED', 422);

        // Siblings may share a guardian mobile/email; student contacts are not globally unique.
        $duplicate = $db->prepare("SELECT id FROM users
            WHERE (? IS NOT NULL AND lower(email)=lower(?) AND (? <> 'student' OR role <> 'student'))
               OR (? IS NOT NULL AND role <> 'student' AND phone=?)
            LIMIT 1");
        $duplicate->execute([$email, $email, $role, $phone, $phone]);
        if ($duplicate->fetchColumn()) api_error('EMAIL_OR_PHONE_ALREADY_REGISTERED', 409);

        $academy = api_get_academy($db, (int)$user['academy_id']);
        $studentId = trim((string)($body['studentId'] ?? ''));
        $level = strtolower(trim((string)($body['level'] ?? '')));
        $level = $level !== '' ? $level : null;
        $guardianName = trim((string)($body['guardianName'] ?? '')) ?: null;
        $guardianPhoneRaw = trim((string)($body['guardianPhone'] ?? ''));
        $guardianPhone = $guardianPhoneRaw !== '' ? api_normalize_phone($guardianPhoneRaw) : null;
        $specialty = trim((string)($body['specialty'] ?? '')) ?: null;
        if ($role === 'student') {
            if ($studentId !== '' && api_text_length($studentId) > 50) api_error('INVALID_STUDENT_ID', 422);
            if ($level !== null && !in_array($level, ['primary','mid','pro'], true)) api_error('INVALID_STUDENT_LEVEL', 422);
            if ($guardianName !== null && api_text_length($guardianName) > 120) api_error('INVALID_GUARDIAN_NAME', 422);
            if ($guardianPhoneRaw !== '' && ($guardianPhone === null || !preg_match('/^\\+?[0-9]{7,15}$/', $guardianPhone))) api_error('INVALID_GUARDIAN_MOBILE', 422);
            if ($studentId !== '') {
                $rollCheck = $db->prepare('SELECT 1 FROM student_profiles sp JOIN users u ON u.id=sp.user_id WHERE u.academy_id=? AND sp.roll=? LIMIT 1');
                $rollCheck->execute([(int)$user['academy_id'], $studentId]);
                if ($rollCheck->fetchColumn()) api_error('STUDENT_ID_ALREADY_EXISTS', 409);
            }
        } elseif ($specialty !== null && api_text_length($specialty) > 120) {
            api_error('INVALID_SPECIALTY', 422);
        }

        $db->beginTransaction();
        try {
            $temporaryPassword = api_generate_temporary_password(12);
            $now = api_now();
            $insert = $db->prepare("INSERT INTO users(academy_id,email,phone,display_name,password_hash,role,status,created_at,must_change_password)
                VALUES(?,?,?,?,?,?, 'pending', ?,1)");
            $insert->execute([(int)$user['academy_id'],$email,$phone,$name,password_hash($temporaryPassword,PASSWORD_DEFAULT),$role,$now]);
            $newUserId = (int)$db->lastInsertId();
            if ($role === 'student') {
                if ($studentId === '') $studentId = (string)$academy['code'] . '-S-' . str_pad((string)$newUserId, 6, '0', STR_PAD_LEFT);
                $db->prepare("INSERT INTO student_profiles(user_id,roll,level,status,guardian_name,guardian_phone) VALUES(?,?,?,'pending',?,?)")
                    ->execute([$newUserId,$studentId,$level,$guardianName,$guardianPhone]);
                $loginId = $studentId;
            } else {
                $db->prepare("INSERT INTO ustad_profiles(user_id,specialty,status) VALUES(?,?,'pending')")
                    ->execute([$newUserId,$specialty]);
                $loginId = 'U-' . str_pad((string)$newUserId, 6, '0', STR_PAD_LEFT);
            }
            $db->prepare("INSERT INTO approval_requests(academy_id,user_id,requested_role,status,requested_at) VALUES(?,?,?,'pending',?)")
                ->execute([(int)$user['academy_id'],$newUserId,$role,$now]);
            api_audit($db,(int)$user['academy_id'],(int)$user['id'],'account.created','user',(string)$newUserId,[
                'role'=>$role,'loginId'=>$loginId,'approvalRequired'=>true,'createdByPrincipal'=>true
            ]);
            $db->commit();
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            throw $e;
        }
        api_json_response([
            'ok'=>true,'userId'=>$newUserId,'role'=>$role,'name'=>$name,
            'loginId'=>$loginId,'temporaryPassword'=>$temporaryPassword,
            'approvalRequired'=>true,'mustChangePassword'=>true,'shownOnce'=>true
        ]);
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

        // Reversible access control: retain the student profile and all learning history.
        if (array_key_exists('status', $body)) {
            $status = (string) $body['status'];
            if (!in_array($status, ['active', 'inactive'], true)) api_error('INVALID_STUDENT_STATUS', 422);
            // Keep student_profiles.status unchanged: "inactive" is not an allowed
            // profile state. users.status alone controls login access.
            $db->beginTransaction();
            $db->prepare('UPDATE users SET status = ? WHERE id = ?')->execute([$status === 'active' ? 'approved' : 'suspended', $studentId]);
            api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'student.access_' . $status, 'student', (string) $studentId);
            $db->commit();
            api_json_response(['ok' => true, 'studentUserId' => $studentId, 'status' => $status]);
        }

        $name = isset($body['displayName']) ? trim((string) $body['displayName']) : null;
        if ($name !== null && ($name === '' || api_text_length($name) > 120)) api_error('INVALID_DISPLAY_NAME', 422);
        $roll = array_key_exists('roll', $body) ? trim((string) $body['roll']) : $student['roll'];
        $level = array_key_exists('level', $body) ? ($body['level'] === '' ? null : (string) $body['level']) : $student['level'];
        if ($level !== null && !in_array($level, ['primary', 'mid', 'pro'], true)) api_error('INVALID_STUDENT_LEVEL', 422);
        $guardianPhone = array_key_exists('guardianPhone', $body)
            ? api_normalize_phone((string) $body['guardianPhone'])
            : $student['guardian_phone'];
        $dateOfBirth = array_key_exists('dateOfBirth', $body)
            ? api_validate_date_of_birth($body['dateOfBirth'], false)
            : $student['date_of_birth'];
        $ustadId = array_key_exists('ustadUserId', $body)
            ? ($body['ustadUserId'] === null || $body['ustadUserId'] === '' ? null : (int) $body['ustadUserId'])
            : ($student['ustad_user_id'] !== null ? (int) $student['ustad_user_id'] : null);

        if ($ustadId === null) api_error('STUDENT_USTAD_REQUIRED', 422);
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
            'UPDATE student_profiles SET roll = ?, level = ?, ustad_user_id = ?, guardian_phone = ?, date_of_birth = ? WHERE user_id = ?'
        )->execute([$roll !== '' ? $roll : null, $level, $ustadId, $guardianPhone, $dateOfBirth, $studentId]);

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
            'dateOfBirthUpdated' => array_key_exists('dateOfBirth', $body),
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
            $db->beginTransaction();
            $db->prepare('UPDATE ustad_profiles SET status = ? WHERE user_id = ?')->execute([$body['status'], $ustadId]);
            $db->prepare('UPDATE users SET status = ? WHERE id = ?')->execute([$body['status'] === 'active' ? 'approved' : 'suspended', $ustadId]);
            api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'ustad.access_' . $body['status'], 'ustad', (string) $ustadId);
            $db->commit();
            api_json_response(['ok' => true, 'ustadUserId' => $ustadId, 'status' => $body['status']]);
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

    if (($method === 'GET' || $method === 'PATCH') && $path === 'live/settings') {
        $user=api_current_user($db);
        if($method==='GET'){
            $academyId=(int)$user['academy_id'];
            if($user['role']==='vartex_admin'){$code=strtoupper(trim((string)($_GET['academyCode']??'')));$find=$db->prepare('SELECT id FROM academies WHERE code=?');$find->execute([$code]);$academyId=(int)$find->fetchColumn();if($academyId<=0)api_error('ACADEMY_NOT_FOUND',404);}
            $stmt=$db->prepare('SELECT latitude,longitude,timezone,prayer_method,whatsapp_group_url,attendance_open_minutes,minimum_attendance_minutes FROM academy_live_settings WHERE academy_id=?');$stmt->execute([$academyId]);$settings=$stmt->fetch();
            if(!$settings)$settings=['latitude'=>23.8103,'longitude'=>90.4125,'timezone'=>'Asia/Dhaka','prayer_method'=>1,'whatsapp_group_url'=>null,'attendance_open_minutes'=>30,'minimum_attendance_minutes'=>15];
            api_json_response(['ok'=>true,'settings'=>$settings]);
        }
        api_require_csrf();api_require_role($user,['principal']);$body=api_request_json();
        $lat=(float)($body['latitude']??23.8103);$lon=(float)($body['longitude']??90.4125);$timezone=trim((string)($body['timezone']??'Asia/Dhaka'));$methodId=(int)($body['prayerMethod']??1);$group=trim((string)($body['whatsappGroupUrl']??''));$open=(int)($body['attendanceOpenMinutes']??30);$minimum=(int)($body['minimumAttendanceMinutes']??15);
        if($lat < -90 || $lat > 90 || $lon < -180 || $lon > 180)api_error('INVALID_COORDINATES',422);
        if(!in_array($timezone,timezone_identifiers_list(),true))api_error('INVALID_TIMEZONE',422);
        if($methodId<0||$methodId>23||$open<0||$open>180||$minimum<1||$minimum>60)api_error('INVALID_LIVE_SETTINGS',422);
        if($group!==''&&(!filter_var($group,FILTER_VALIDATE_URL)||!preg_match('#^https://(chat\.whatsapp\.com|whatsapp\.com)/#i',$group)))api_error('INVALID_WHATSAPP_GROUP_URL',422);
        $db->prepare('INSERT INTO academy_live_settings(academy_id,latitude,longitude,timezone,prayer_method,whatsapp_group_url,attendance_open_minutes,minimum_attendance_minutes,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(academy_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,timezone=excluded.timezone,prayer_method=excluded.prayer_method,whatsapp_group_url=excluded.whatsapp_group_url,attendance_open_minutes=excluded.attendance_open_minutes,minimum_attendance_minutes=excluded.minimum_attendance_minutes,updated_by=excluded.updated_by,updated_at=excluded.updated_at')
          ->execute([(int)$user['academy_id'],$lat,$lon,$timezone,$methodId,$group?:null,$open,$minimum,(int)$user['id'],api_now()]);
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'live.settings_updated','academy',(string)$user['academy_id']);api_json_response(['ok'=>true]);
    }

    if($method==='POST'&&$path==='live/sessions/start'){
        api_require_csrf();
        $user=api_current_user($db);
        api_require_role($user,['principal','ustad']);
        $body=api_request_json();
        $title=trim((string)($body['title']??''));
        if($title==='')$title='অতিরিক্ত লাইভ অডিও ক্লাস';
        if(api_text_length($title)>100)api_error('LIVE_CLASS_TITLE_TOO_LONG',422);
        $duration=(int)($body['durationMinutes']??60);
        if($duration<15||$duration>180)api_error('INVALID_LIVE_CLASS_DURATION',422);
        $academyId=(int)$user['academy_id'];
        $settingsStmt=$db->prepare('SELECT timezone FROM academy_live_settings WHERE academy_id=?');
        $settingsStmt->execute([$academyId]);
        $timezoneName=(string)($settingsStmt->fetchColumn()?:'Asia/Dhaka');
        try{$timezone=new DateTimeZone($timezoneName);}catch(Throwable $e){$timezone=new DateTimeZone('Asia/Dhaka');}
        $localNow=new DateTimeImmutable('now',$timezone);
        $startUtc=$localNow->setTimezone(new DateTimeZone('UTC'));
        $endUtc=$startUtc->modify('+'.$duration.' minutes');
        $ustadId=0;
        if($user['role']==='ustad'){
            $ustadId=(int)$user['id'];
        }else{
            $ustadId=(int)($body['ustadUserId']??0);
            if($ustadId>0){
                $check=$db->prepare("SELECT COUNT(*) FROM users u JOIN ustad_profiles p ON p.user_id=u.id WHERE u.id=? AND u.academy_id=? AND u.role='ustad' AND u.status='approved' AND p.status='active'");
                $check->execute([$ustadId,$academyId]);
                if((int)$check->fetchColumn()!==1)api_error('USTAD_NOT_AVAILABLE',422);
            }
        }
        $academyStmt=$db->prepare('SELECT room_slug FROM academies WHERE id=?');
        $academyStmt->execute([$academyId]);
        $roomSlug=(string)$academyStmt->fetchColumn();
        if($roomSlug==='')api_error('ACADEMY_NOT_FOUND',404);
        $room='Tadabbur-'.$roomSlug.'-extra-'.bin2hex(random_bytes(10));
        $sessionDate=$localNow->format('Y-m-d');
        $nowIso=api_now();
        $stmt=$db->prepare("INSERT INTO live_sessions(academy_id,session_date,session_type,title,created_by,starts_at,ends_at,ustad_user_id,status,room_name,created_at,updated_at) VALUES(?,?,'adhoc',?,?,?,?,?,'live',?,?,?)");
        $stmt->execute([$academyId,$sessionDate,$title,(int)$user['id'],$startUtc->format('Y-m-d\TH:i:s\Z'),$endUtc->format('Y-m-d\TH:i:s\Z'),$ustadId?:null,$room,$nowIso,$nowIso]);
        $sessionId=(int)$db->lastInsertId();
        api_audit($db,$academyId,(int)$user['id'],'live.adhoc_session_started','live_session',(string)$sessionId,['title'=>$title,'durationMinutes'=>$duration,'ustadUserId'=>$ustadId?:null]);
        $read=$db->prepare('SELECT s.*,u.display_name AS ustad_name FROM live_sessions s LEFT JOIN users u ON u.id=s.ustad_user_id WHERE s.id=? AND s.academy_id=?');
        $read->execute([$sessionId,$academyId]);
        api_json_response(['ok'=>true,'session'=>$read->fetch()],201);
    }

    if($method==='GET'&&$path==='live/sessions'){
        $user=api_current_user($db);$academyId=(int)$user['academy_id'];
        if($user['role']==='vartex_admin'){$code=strtoupper(trim((string)($_GET['academyCode']??'')));$find=$db->prepare('SELECT id FROM academies WHERE code=?');$find->execute([$code]);$academyId=(int)$find->fetchColumn();if($academyId<=0)api_error('ACADEMY_NOT_FOUND',404);}
        $timezoneStmt=$db->prepare('SELECT timezone FROM academy_live_settings WHERE academy_id=?');$timezoneStmt->execute([$academyId]);$academyTimezone=(string)($timezoneStmt->fetchColumn()?:'Asia/Dhaka');$localToday=(new DateTimeImmutable('now',new DateTimeZone($academyTimezone)))->format('Y-m-d');
        $fromDate=trim((string)($_GET['from']??$localToday));$toDate=trim((string)($_GET['to']??(new DateTimeImmutable($localToday,new DateTimeZone($academyTimezone)))->modify('+7 days')->format('Y-m-d')));
        if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$fromDate)||!preg_match('/^\d{4}-\d{2}-\d{2}$/',$toDate))api_error('INVALID_DATE_RANGE',422);
        $cursor=new DateTimeImmutable($fromDate,new DateTimeZone('UTC'));$last=new DateTimeImmutable($toDate,new DateTimeZone('UTC'));if($last<$cursor||$last->diff($cursor)->days>14)api_error('INVALID_DATE_RANGE',422);
        while($cursor<=$last){try{api_live_create_daily_sessions($db,$academyId,$cursor->format('Y-m-d'));}catch(Throwable $e){error_log('Live class schedule generation failed: '.$e->getMessage());}$cursor=$cursor->modify('+1 day');}
        $nowIso=api_now();$db->prepare("UPDATE live_sessions SET status=CASE WHEN starts_at<=? AND ends_at>? THEN 'live' WHEN ends_at<=? THEN 'completed' ELSE status END,updated_at=? WHERE academy_id=? AND session_date BETWEEN ? AND ? AND status<>'cancelled'")->execute([$nowIso,$nowIso,$nowIso,$nowIso,$academyId,$fromDate,$toDate]);
        $stmt=$db->prepare("SELECT s.*,u.display_name AS ustad_name,(SELECT af.id FROM audio_files af WHERE af.session_id=s.id AND af.purpose='class_recording' AND af.deleted_at IS NULL ORDER BY af.created_at DESC LIMIT 1) AS recording_audio_id FROM live_sessions s LEFT JOIN users u ON u.id=s.ustad_user_id WHERE s.academy_id=? AND s.session_date BETWEEN ? AND ? AND (? = 'all' OR s.ustad_user_id IS NULL OR s.ustad_user_id = ?) ORDER BY s.starts_at");$stmt->execute([$academyId,$fromDate,$toDate,$user['role']==='ustad'?'assigned':'all',(int)$user['id']]);api_json_response(['ok'=>true,'items'=>$stmt->fetchAll()]);
    }

    if($method==='PATCH'&&count($segments)===3&&$segments[0]==='live'&&$segments[1]==='sessions'&&ctype_digit($segments[2])){
        api_require_csrf();$user=api_current_user($db);api_require_role($user,['principal']);$body=api_request_json();$ustadId=(int)($body['ustadUserId']??0);
        if($ustadId>0){$check=$db->prepare("SELECT COUNT(*) FROM users u JOIN ustad_profiles p ON p.user_id=u.id WHERE u.id=? AND u.academy_id=? AND u.role='ustad' AND u.status='approved' AND p.status='active'");$check->execute([$ustadId,(int)$user['academy_id']]);if((int)$check->fetchColumn()!==1)api_error('USTAD_NOT_AVAILABLE',422);}
        $stmt=$db->prepare('UPDATE live_sessions SET ustad_user_id=?,updated_at=? WHERE id=? AND academy_id=?');$stmt->execute([$ustadId>0?$ustadId:null,api_now(),(int)$segments[2],(int)$user['academy_id']]);if($stmt->rowCount()===0){$exists=$db->prepare('SELECT COUNT(*) FROM live_sessions WHERE id=? AND academy_id=?');$exists->execute([(int)$segments[2],(int)$user['academy_id']]);if((int)$exists->fetchColumn()!==1)api_error('LIVE_SESSION_NOT_FOUND',404);}
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'live.session_ustad_assigned','live_session',$segments[2],['ustadUserId'=>$ustadId?:null]);api_json_response(['ok'=>true]);
    }

    if($method==='GET'&&$path==='certificates'){
        $user=api_current_user($db);
        api_require_role($user,['principal','student','ustad','vartex_admin']);
        $academyId=(int)($user['academy_id']??0);
        if($user['role']==='vartex_admin'){
            $code=strtoupper(trim((string)($_GET['academyCode']??'')));
            if($code==='')api_error('ACADEMY_CODE_REQUIRED',422);
            $academy=api_get_academy($db,$code);$academyId=(int)$academy['id'];
        }
        if($academyId<=0)api_error('ACADEMY_NOT_FOUND',404);
        $where='c.academy_id=?';$params=[$academyId];
        if($user['role']==='student'){$where.=' AND c.student_user_id=?';$params[]=(int)$user['id'];}
        elseif($user['role']==='ustad'){$where.=' AND EXISTS(SELECT 1 FROM student_profiles spx WHERE spx.user_id=c.student_user_id AND spx.ustad_user_id=?)';$params[]=(int)$user['id'];}
        $stmt=$db->prepare("SELECT c.id,c.academy_id,c.student_user_id,c.certificate_no,c.certificate_type,c.issue_date,c.effective_date,c.course_title,c.reason,c.remarks,c.status,c.issued_by,c.revoked_by,c.revoked_at,c.revoke_reason,c.created_at,c.updated_at,s.display_name AS student_name,sp.roll AS student_id,sp.level AS student_level,sp.guardian_name,a.name AS academy_name,issuer.display_name AS issued_by_name,revoker.display_name AS revoked_by_name FROM academy_certificates c JOIN users s ON s.id=c.student_user_id JOIN student_profiles sp ON sp.user_id=s.id JOIN academies a ON a.id=c.academy_id JOIN users issuer ON issuer.id=c.issued_by LEFT JOIN users revoker ON revoker.id=c.revoked_by WHERE ".$where." ORDER BY c.created_at DESC,c.id DESC LIMIT 500");
        $stmt->execute($params);api_json_response(['ok'=>true,'items'=>$stmt->fetchAll()]);
    }

    if($method==='POST'&&$path==='certificates'){
        api_require_csrf();$user=api_current_user($db);api_require_role($user,['principal']);
        $body=api_request_json();$academyId=(int)$user['academy_id'];
        $studentUserId=(int)($body['studentUserId']??0);
        $type=strtolower(trim((string)($body['certificateType']??'')));
        if(!in_array($type,['transfer','studentship','completion'],true))api_error('INVALID_CERTIFICATE_TYPE',422);
        $issueDate=trim((string)($body['issueDate']??gmdate('Y-m-d')));
        $effectiveDate=trim((string)($body['effectiveDate']??''));
        $validDate=static function(string $value):bool{
            if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$value))return false;
            $date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);
            return $date instanceof DateTimeImmutable && $date->format('Y-m-d')===$value;
        };
        if(!$validDate($issueDate))api_error('INVALID_ISSUE_DATE',422);
        if($effectiveDate!==''&&!$validDate($effectiveDate))api_error('INVALID_EFFECTIVE_DATE',422);
        $courseTitle=trim((string)($body['courseTitle']??''));
        $reason=trim((string)($body['reason']??''));
        $remarks=trim((string)($body['remarks']??''));
        if($type==='transfer'&&$reason==='')api_error('TRANSFER_REASON_REQUIRED',422);
        if($type==='completion'&&$courseTitle==='')api_error('COMPLETION_COURSE_REQUIRED',422);
        if($type==='completion'&&$effectiveDate==='')api_error('COMPLETION_DATE_REQUIRED',422);
        if(api_text_length($courseTitle)>150||api_text_length($reason)>300||api_text_length($remarks)>500)api_error('CERTIFICATE_FIELD_TOO_LONG',422);
        $studentStmt=$db->prepare("SELECT u.id,u.display_name,sp.roll,sp.level,sp.guardian_name FROM users u JOIN student_profiles sp ON sp.user_id=u.id WHERE u.id=? AND u.academy_id=? AND u.role='student' AND u.status='approved' AND sp.status='active'");
        $studentStmt->execute([$studentUserId,$academyId]);$student=$studentStmt->fetch();
        if(!$student)api_error('ACTIVE_STUDENT_NOT_FOUND',404);
        $academyStmt=$db->prepare('SELECT code,name FROM academies WHERE id=?');$academyStmt->execute([$academyId]);$academy=$academyStmt->fetch();
        if(!$academy)api_error('ACADEMY_NOT_FOUND',404);
        $typeCode=['transfer'=>'TC','studentship'=>'SC','completion'=>'CC'][$type];
        $now=api_now();$placeholder='TMP-'.bin2hex(random_bytes(10));
        try{
            $db->beginTransaction();
            $insert=$db->prepare("INSERT INTO academy_certificates(academy_id,student_user_id,certificate_no,certificate_type,issue_date,effective_date,course_title,reason,remarks,status,issued_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'issued',?,?,?)");
            $insert->execute([$academyId,$studentUserId,$placeholder,$type,$issueDate,$effectiveDate!==''?$effectiveDate:null,$courseTitle!==''?$courseTitle:null,$reason!==''?$reason:null,$remarks!==''?$remarks:null,(int)$user['id'],$now,$now]);
            $certificateId=(int)$db->lastInsertId();
            $certificateNo=strtoupper((string)$academy['code']).'-'.$typeCode.'-'.substr($issueDate,0,4).'-'.str_pad((string)$certificateId,6,'0',STR_PAD_LEFT);
            $db->prepare('UPDATE academy_certificates SET certificate_no=?,updated_at=? WHERE id=? AND academy_id=?')->execute([$certificateNo,$now,$certificateId,$academyId]);
            api_audit($db,$academyId,(int)$user['id'],'academy.certificate_issued','academy_certificate',(string)$certificateId,['certificateNo'=>$certificateNo,'certificateType'=>$type,'studentUserId'=>$studentUserId]);
            $db->commit();
            api_json_response(['ok'=>true,'certificate'=>['id'=>$certificateId,'certificateNo'=>$certificateNo,'certificateType'=>$type,'studentUserId'=>$studentUserId,'studentName'=>$student['display_name'],'studentId'=>$student['roll'],'issueDate'=>$issueDate,'status'=>'issued']],201);
        }catch(Throwable $e){
            if($db->inTransaction())$db->rollBack();
            error_log('Academy certificate issue failed: '.$e->getMessage());
            api_error('CERTIFICATE_ISSUE_FAILED',500);
        }
    }

    if($method==='PATCH'&&count($segments)===3&&$segments[0]==='certificates'&&ctype_digit($segments[1])&&$segments[2]==='revoke'){
        api_require_csrf();$user=api_current_user($db);api_require_role($user,['principal']);
        $body=api_request_json();$reason=trim((string)($body['reason']??''));
        if($reason==='')api_error('REVOCATION_REASON_REQUIRED',422);
        if(api_text_length($reason)>500)api_error('REVOCATION_REASON_TOO_LONG',422);
        $id=(int)$segments[1];$academyId=(int)$user['academy_id'];
        $find=$db->prepare('SELECT certificate_no,status FROM academy_certificates WHERE id=? AND academy_id=?');$find->execute([$id,$academyId]);$certificate=$find->fetch();
        if(!$certificate)api_error('CERTIFICATE_NOT_FOUND',404);
        if($certificate['status']!=='issued')api_error('CERTIFICATE_ALREADY_REVOKED',409);
        $now=api_now();
        try{
            $db->beginTransaction();
            $update=$db->prepare("UPDATE academy_certificates SET status='revoked',revoked_by=?,revoked_at=?,revoke_reason=?,updated_at=? WHERE id=? AND academy_id=? AND status='issued'");
            $update->execute([(int)$user['id'],$now,$reason,$now,$id,$academyId]);
            if($update->rowCount()!==1){$db->rollBack();api_error('CERTIFICATE_ALREADY_REVOKED',409);}
            api_audit($db,$academyId,(int)$user['id'],'academy.certificate_revoked','academy_certificate',(string)$id,['certificateNo'=>$certificate['certificate_no'],'reason'=>$reason]);
            $db->commit();
        }catch(Throwable $e){
            if($db->inTransaction())$db->rollBack();
            error_log('Academy certificate revoke failed: '.$e->getMessage());
            api_error('CERTIFICATE_REVOKE_FAILED',500);
        }
        api_json_response(['ok'=>true,'status'=>'revoked']);
    }

    if($method==='GET'&&$path==='live/attendance'){
        $user=api_current_user($db);
        $academyId=(int)($user['academy_id']??0);
        if($user['role']==='vartex_admin'){
            $code=strtoupper(trim((string)($_GET['academyCode']??'')));
            $find=$db->prepare('SELECT id FROM academies WHERE code=?');$find->execute([$code]);
            $academyId=(int)$find->fetchColumn();if($academyId<=0)api_error('ACADEMY_NOT_FOUND',404);
        } elseif(!in_array($user['role'],['student','ustad','principal'],true)) api_error('FORBIDDEN',403);
        $staleCutoff=gmdate('Y-m-d\\TH:i:s\\Z',time()-90);
        $stale=$db->prepare("UPDATE hifz_live_attendance SET left_at=last_seen_at,duration_seconds=MAX(0,CAST(strftime('%s',last_seen_at) AS INTEGER)-CAST(strftime('%s',joined_at) AS INTEGER)),updated_at=? WHERE academy_id=? AND left_at IS NULL AND last_seen_at<?");
        $stale->execute([api_now(),$academyId,$staleCutoff]);
        $sessionId=(int)($_GET['sessionId']??0);
        $liveWhere='a.academy_id=?';$liveParams=[$academyId];
        if($sessionId>0){$liveWhere.=' AND a.session_id=?';$liveParams[]=$sessionId;}
        if($user['role']==='student'){$liveWhere.=' AND a.student_user_id=?';$liveParams[]=(int)$user['id'];}
        elseif($user['role']==='ustad'){$liveWhere.=' AND (s.ustad_user_id=? OR EXISTS(SELECT 1 FROM student_profiles sp2 WHERE sp2.user_id=a.student_user_id AND sp2.ustad_user_id=?))';$liveParams[]=(int)$user['id'];$liveParams[]=(int)$user['id'];}
        $liveStmt=$db->prepare('SELECT a.*,u.display_name AS student_name,sp.roll,s.session_date,s.session_type,s.starts_at,s.ends_at FROM live_attendance a JOIN users u ON u.id=a.student_user_id LEFT JOIN student_profiles sp ON sp.user_id=u.id JOIN live_sessions s ON s.id=a.session_id WHERE '.$liveWhere.' ORDER BY a.checkin_at DESC LIMIT 500');
        $liveStmt->execute($liveParams);$items=$liveStmt->fetchAll();
        foreach($items as &$item){$item['record_type']='live_session';}unset($item);

        // Hifz room presence is not attached to a scheduled live_session; omit it from a session-specific query.
        if ($sessionId <= 0) {
            $hifzWhere='ha.academy_id=?';$hifzParams=[$academyId];
            if($user['role']==='student'){$hifzWhere.=' AND ha.student_user_id=?';$hifzParams[]=(int)$user['id'];}
            elseif($user['role']==='ustad'){$hifzWhere.=' AND (ha.ustad_user_id=? OR EXISTS(SELECT 1 FROM student_profiles sp2 WHERE sp2.user_id=ha.student_user_id AND sp2.ustad_user_id=?))';$hifzParams[]=(int)$user['id'];$hifzParams[]=(int)$user['id'];}
            $hifzStmt=$db->prepare("SELECT ha.id,ha.academy_id,NULL AS session_id,ha.student_user_id,'hifz_live' AS source,ha.status,ha.joined_at AS checkin_at,ha.joined_at,ha.left_at,ha.duration_seconds,ha.verified_by,ha.verified_at,ha.verification_note,ha.created_at,ha.updated_at,u.display_name AS student_name,sp.roll,date(ha.joined_at) AS session_date,'hifz_live' AS session_type,ha.ustad_user_id,ustad.display_name AS ustad_name,'hifz_live' AS record_type FROM hifz_live_attendance ha JOIN users u ON u.id=ha.student_user_id LEFT JOIN student_profiles sp ON sp.user_id=u.id JOIN users ustad ON ustad.id=ha.ustad_user_id WHERE ".$hifzWhere." ORDER BY ha.joined_at DESC LIMIT 500");
            $hifzStmt->execute($hifzParams);$items=array_merge($items,$hifzStmt->fetchAll());
        }
        usort($items,static fn(array $a,array $b):int=>strcmp((string)$b['checkin_at'],(string)$a['checkin_at']));
        api_json_response(['ok'=>true,'items'=>array_slice($items,0,500)]);
    }

    if($method==='POST'&&count($segments)===3&&$segments[0]==='live'&&$segments[1]==='sessions'&&in_array($segments[2],['whatsapp-checkin','jitsi-checkin','jitsi-leave'],true)){
        api_require_csrf();$user=api_current_user($db);api_require_role($user,['student']);$sessionId=(int)($_GET['sessionId']??0);if($sessionId<=0)api_error('LIVE_SESSION_REQUIRED',422);$session=api_live_session_for_user($db,$user,$sessionId);
        $settingsStmt=$db->prepare('SELECT attendance_open_minutes FROM academy_live_settings WHERE academy_id=?');$settingsStmt->execute([(int)$user['academy_id']]);$openMinutes=(int)($settingsStmt->fetchColumn()?:30);
        $now=time();$start=(new DateTimeImmutable($session['starts_at'],new DateTimeZone('UTC')))->getTimestamp();$end=(new DateTimeImmutable($session['ends_at'],new DateTimeZone('UTC')))->getTimestamp();if($now<$start-$openMinutes*60||$now>$end+15*60)api_error('ATTENDANCE_WINDOW_CLOSED',409);
        $source=$segments[2]==='whatsapp-checkin'?'whatsapp':'jitsi';
        if($segments[2]==='jitsi-leave'){
            if((getenv('JITSI_WEBHOOK_SECRET')?:'')!=='')api_json_response(['ok'=>true,'trustedWebhookExpected'=>true]);
            $existing=$db->prepare('SELECT id,checkin_at,joined_at FROM live_attendance WHERE session_id=? AND student_user_id=?');$existing->execute([$sessionId,(int)$user['id']]);$row=$existing->fetch();if(!$row)api_error('ATTENDANCE_JOIN_NOT_FOUND',404);
            $leftAt=api_now();$joinedAt=(string)($row['joined_at']?:$row['checkin_at']);$duration=max(0,time()-(new DateTimeImmutable($joinedAt,new DateTimeZone('UTC')))->getTimestamp());
            $db->prepare('UPDATE live_attendance SET left_at=?,duration_seconds=?,updated_at=? WHERE id=?')->execute([$leftAt,$duration,$leftAt,(int)$row['id']]);
            $db->prepare('INSERT INTO live_attendance_events(attendance_id,event_type,event_at,metadata_json) VALUES(?,?,?,?)')->execute([(int)$row['id'],'jitsi_client_left_event',$leftAt,json_encode(['durationSeconds'=>$duration],JSON_UNESCAPED_SLASHES)]);
            api_audit($db,(int)$user['academy_id'],(int)$user['id'],'attendance.jitsi_left','live_attendance',(string)$row['id'],['durationSeconds'=>$duration]);api_json_response(['ok'=>true,'durationSeconds'=>$duration]);
        }
        $existing=$db->prepare('SELECT id,status FROM live_attendance WHERE session_id=? AND student_user_id=?');$existing->execute([$sessionId,(int)$user['id']]);$row=$existing->fetch();
        if($row){$attendanceId=(int)$row['id'];if($row['status']==='rejected')api_error('ATTENDANCE_ALREADY_REJECTED',409);$db->prepare('UPDATE live_attendance SET source=?,joined_at=COALESCE(joined_at,?),updated_at=? WHERE id=?')->execute([$source,api_now(),api_now(),$attendanceId]);}
        else{$db->prepare('INSERT INTO live_attendance(academy_id,session_id,student_user_id,source,status,checkin_at,joined_at,created_at,updated_at) VALUES(?,?,?,?,\'pending\',?,?,?,?)')->execute([(int)$user['academy_id'],$sessionId,(int)$user['id'],$source,api_now(),api_now(),api_now(),api_now()]);$attendanceId=(int)$db->lastInsertId();}
        $event=$source==='whatsapp'?'student_self_report':'jitsi_client_join_event';$db->prepare('INSERT INTO live_attendance_events(attendance_id,event_type,event_at,metadata_json) VALUES(?,?,?,?)')->execute([$attendanceId,$event,api_now(),json_encode(['source'=>$source],JSON_UNESCAPED_SLASHES)]);
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'attendance.'.$source.'_reported','live_attendance',(string)$attendanceId,['sessionId'=>$sessionId]);api_json_response(['ok'=>true,'attendanceId'=>$attendanceId,'status'=>'pending','source'=>$source],$row?200:201);
    }

    if($method==='PATCH'&&count($segments)===3&&$segments[0]==='hifz'&&$segments[1]==='live-attendance'&&ctype_digit($segments[2])){
        api_require_csrf();$user=api_current_user($db);api_require_role($user,['principal','ustad']);
        $body=api_request_json();$decision=(string)($body['decision']??'');
        if(!in_array($decision,['verify','reject'],true))api_error('INVALID_ATTENDANCE_DECISION',422);
        $stmt=$db->prepare('SELECT * FROM hifz_live_attendance WHERE id=? AND academy_id=?');$stmt->execute([(int)$segments[2],(int)$user['academy_id']]);$row=$stmt->fetch();
        if(!$row)api_error('ATTENDANCE_NOT_FOUND',404);
        if($user['role']==='ustad'&&(int)$row['ustad_user_id']!==(int)$user['id'])api_error('FORBIDDEN',403);
        $status=$decision==='verify'?'verified':'rejected';$now=api_now();
        $db->prepare('UPDATE hifz_live_attendance SET status=?,verified_by=?,verified_at=?,verification_note=?,updated_at=? WHERE id=?')
            ->execute([$status,(int)$user['id'],$now,trim((string)($body['note']??''))?:null,$now,(int)$row['id']]);
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'hifz.attendance.'.$decision,'hifz_live_attendance',(string)$row['id'],['studentUserId'=>(int)$row['student_user_id']]);
        api_json_response(['ok'=>true,'status'=>$status]);
    }

    if($method==='PATCH'&&count($segments)===3&&$segments[0]==='live'&&$segments[1]==='attendance'&&ctype_digit($segments[2])){
        api_require_csrf();$user=api_current_user($db);api_require_role($user,['principal','ustad']);$body=api_request_json();$decision=(string)($body['decision']??'');if(!in_array($decision,['verify','reject'],true))api_error('INVALID_ATTENDANCE_DECISION',422);
        $stmt=$db->prepare('SELECT a.*,s.ustad_user_id FROM live_attendance a JOIN live_sessions s ON s.id=a.session_id WHERE a.id=? AND a.academy_id=?');$stmt->execute([(int)$segments[2],(int)$user['academy_id']]);$row=$stmt->fetch();if(!$row)api_error('ATTENDANCE_NOT_FOUND',404);
        if($user['role']==='ustad'&&$row['ustad_user_id']!==null&&(int)$row['ustad_user_id']!==(int)$user['id'])api_error('FORBIDDEN',403);
        $status=$decision==='verify'?'verified':'rejected';$db->prepare('UPDATE live_attendance SET status=?,verified_by=?,verified_at=?,verification_note=?,updated_at=? WHERE id=?')->execute([$status,(int)$user['id'],api_now(),trim((string)($body['note']??''))?:null,api_now(),(int)$row['id']]);
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'attendance.'.$decision,'live_attendance',(string)$row['id'],['source'=>$row['source']]);api_json_response(['ok'=>true,'status'=>$status]);
    }

    if($method==='GET'&&count($segments)===3&&$segments[0]==='live'&&$segments[1]==='sessions'&&ctype_digit($segments[2])){
        $user=api_current_user($db);$session=api_live_session_for_user($db,$user,(int)$segments[2]);$domain=preg_replace('/[^a-z0-9.-]/i','',getenv('JITSI_DOMAIN')?:'meet.ffmuc.net');$token=api_jitsi_token($user,$domain,(string)$session['room_name']);$url='https://'.$domain.'/'.rawurlencode((string)$session['room_name']);if($token!==null)$url.='?jwt='.rawurlencode($token);$url.='#config.startAudioOnly=true&config.startWithVideoMuted=true&config.prejoinPageEnabled=false';api_json_response(['ok'=>true,'roomUrl'=>$url,'jwtConfigured'=>$token!==null,'session'=>$session]);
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
        // fileinfo may report the container MIME (video/webm, video/mp4,
        // application/ogg) even when MediaRecorder captured audio only.
        $extensions = [
            'audio/webm' => 'webm',
            'video/webm' => 'webm',
            'audio/ogg' => 'ogg',
            'application/ogg' => 'ogg',
            'audio/wav' => 'wav',
            'audio/x-wav' => 'wav',
            'audio/mpeg' => 'mp3',
            'audio/mp4' => 'm4a',
            'video/mp4' => 'm4a',
            'audio/aac' => 'aac',
        ];
        if (!isset($extensions[$mime])) api_error('UNSUPPORTED_AUDIO_FORMAT', 415, ['mimeType' => $mime]);

        $purpose = (string) ($_POST['purpose'] ?? 'recitation');
        $sessionId = isset($_POST['sessionId']) ? (int) $_POST['sessionId'] : 0;
        if (!in_array($purpose, ['recitation', 'class_recording'], true)) api_error('INVALID_AUDIO_PURPOSE', 422);
        if ($purpose === 'class_recording') {
            api_require_role($user, ['ustad', 'principal']);
            if ($sessionId <= 0) api_error('LIVE_SESSION_REQUIRED', 422);
            $sessionCheck = $db->prepare('SELECT * FROM live_sessions WHERE id = ? AND academy_id = ?');
            $sessionCheck->execute([$sessionId, (int) $user['academy_id']]);
            $liveSession = $sessionCheck->fetch();
            if (!$liveSession) api_error('LIVE_SESSION_NOT_FOUND', 404);
            if ($user['role'] === 'ustad' && $liveSession['ustad_user_id'] !== null && (int) $liveSession['ustad_user_id'] !== (int) $user['id']) api_error('FORBIDDEN', 403);
        } else {
            $sessionId = 0;
        }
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
            'INSERT INTO audio_files(id,academy_id,uploaded_by,relative_path,mime_type,size_bytes,created_at,expires_at,backup_status,purpose,session_id)
             VALUES(?,?,?,?,?,?,?,?,?,?,?)'
        )->execute([$id, (int) $user['academy_id'], (int) $user['id'], $relative, $mime, (int) $file['size'], $now, $expires, 'not_requested', $purpose, $sessionId > 0 ? $sessionId : null]);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'audio.uploaded', 'audio', $id, [
            'mimeType' => $mime,
            'sizeBytes' => (int) $file['size'],
            'expiresAt' => $expires,
        ]);
        api_json_response(['ok' => true, 'audioId' => $id, 'expiresAt' => $expires], 201);
    }

    if ($method === 'GET' && count($segments) === 2 && $segments[0] === 'audio' && preg_match('/^[a-f0-9]{32}$/', $segments[1])) {
        $user = api_current_user($db);
        $stmt = $db->prepare('SELECT a.*, r.student_user_id FROM audio_files a LEFT JOIN hifz_recitations r ON r.audio_id = a.id WHERE a.id = ? AND a.academy_id = ? AND a.deleted_at IS NULL');
        $stmt->execute([$segments[1], (int) $user['academy_id']]);
        $audio = $stmt->fetch();
        if (!$audio) api_error('AUDIO_NOT_FOUND', 404);
        if ($user['role'] === 'student') {
            if ($audio['purpose'] === 'class_recording') {
                $allowed = $db->prepare("SELECT COUNT(*) FROM live_attendance WHERE session_id = ? AND student_user_id = ? AND status = 'verified'");
                $allowed->execute([(int) $audio['session_id'], (int) $user['id']]);
                if ((int) $allowed->fetchColumn() !== 1) api_error('FORBIDDEN', 403);
            } elseif ((int) $audio['uploaded_by'] !== (int) $user['id']) api_error('FORBIDDEN', 403);
        }
        if ($user['role'] === 'ustad') {
            if ($audio['purpose'] === 'class_recording') {
                $sessionOwner = $db->prepare('SELECT ustad_user_id FROM live_sessions WHERE id = ? AND academy_id = ?');
                $sessionOwner->execute([(int) $audio['session_id'], (int) $user['academy_id']]);
                if ((int) $sessionOwner->fetchColumn() !== (int) $user['id'] && (int) $audio['uploaded_by'] !== (int) $user['id']) api_error('FORBIDDEN', 403);
            } else {
                $assigned = $db->prepare('SELECT COUNT(*) FROM student_profiles WHERE user_id = ? AND ustad_user_id = ?');
                $ownerId = $audio['student_user_id'] !== null ? (int) $audio['student_user_id'] : (int) $audio['uploaded_by'];
                $assigned->execute([$ownerId, (int) $user['id']]);
                if ((int) $assigned->fetchColumn() !== 1) api_error('FORBIDDEN', 403);
            }
        }
        $filePath = api_safe_audio_path((string) $audio['relative_path']);
        if (!is_file($filePath)) api_error('AUDIO_NOT_FOUND', 404);
        header('Content-Type: ' . (string) $audio['mime_type']);
        header('Content-Length: ' . (string) filesize($filePath));
        header('Content-Disposition: inline; filename="hifz-recitation-' . $segments[1] . '"');
        header('Cache-Control: private, no-store, max-age=0');
        readfile($filePath);
        exit;
    }

    if ($method === 'GET' && $path === 'notifications') {
        $user = api_current_user($db);
        $stmt = $db->prepare(
            'SELECT n.id,n.title,n.body,n.related_type,n.related_id,n.read_at,n.created_at,
                    sender.display_name AS sender_name,sender.role AS sender_role
             FROM academy_notifications n
             LEFT JOIN users sender ON sender.id=n.sender_user_id
             WHERE n.academy_id=? AND n.recipient_user_id=?
             ORDER BY n.created_at DESC,n.id DESC LIMIT 100'
        );
        $stmt->execute([(int)$user['academy_id'],(int)$user['id']]);
        api_json_response(['ok'=>true,'items'=>$stmt->fetchAll()]);
    }

    if ($method === 'POST' && $path === 'notifications') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user,['principal','ustad']);
        $body = api_request_json();
        $recipientId=(int)($body['recipientUserId']??0);
        $title=trim((string)($body['title']??'Academy notice'));
        $message=trim((string)($body['body']??''));
        if($recipientId<=0||$title===''||$message===''||api_text_length($title)>120||api_text_length($message)>1000)api_error('INVALID_NOTIFICATION',422);
        $recipient=$db->prepare("SELECT id,role FROM users WHERE id=? AND academy_id=? AND status='approved' AND role IN ('student','ustad','principal')");
        $recipient->execute([$recipientId,(int)$user['academy_id']]);
        $target=$recipient->fetch();
        if(!$target)api_error('NOTIFICATION_RECIPIENT_NOT_FOUND',404);
        if($user['role']==='ustad'){
            if($target['role']!=='student')api_error('FORBIDDEN',403);
            $assigned=$db->prepare('SELECT COUNT(*) FROM student_profiles WHERE user_id=? AND ustad_user_id=? AND status=\'active\'');
            $assigned->execute([$recipientId,(int)$user['id']]);
            if((int)$assigned->fetchColumn()!==1)api_error('FORBIDDEN',403);
        }
        $now=api_now();
        $db->prepare('INSERT INTO academy_notifications(academy_id,sender_user_id,recipient_user_id,title,body,created_at) VALUES(?,?,?,?,?,?)')
            ->execute([(int)$user['academy_id'],(int)$user['id'],$recipientId,$title,$message,$now]);
        $id=(int)$db->lastInsertId();
        $academyCodeStmt=$db->prepare('SELECT code FROM academies WHERE id=?');$academyCodeStmt->execute([(int)$user['academy_id']]);$academyCode=(string)$academyCodeStmt->fetchColumn();
        api_send_push_to_user($db,(int)$user['academy_id'],$recipientId,['title'=>$title,'body'=>$message,'url'=>'/?academy='.rawurlencode($academyCode).'&openTab=hifz','notificationId'=>$id]);
        api_audit($db,(int)$user['academy_id'],(int)$user['id'],'notification.sent','notification',(string)$id,['recipientUserId'=>$recipientId]);
        api_json_response(['ok'=>true,'notificationId'=>$id],201);
    }

    if ($method === 'PATCH' && count($segments)===2 && $segments[0]==='notifications' && ctype_digit($segments[1])) {
        api_require_csrf();
        $user=api_current_user($db);
        $body=api_request_json();
        if(($body['action']??'read')!=='read')api_error('INVALID_NOTIFICATION_ACTION',422);
        $stmt=$db->prepare('UPDATE academy_notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND academy_id=? AND recipient_user_id=?');
        $stmt->execute([api_now(),(int)$segments[1],(int)$user['academy_id'],(int)$user['id']]);
        if($stmt->rowCount()===0){$check=$db->prepare('SELECT COUNT(*) FROM academy_notifications WHERE id=? AND academy_id=? AND recipient_user_id=?');$check->execute([(int)$segments[1],(int)$user['academy_id'],(int)$user['id']]);if((int)$check->fetchColumn()!==1)api_error('NOTIFICATION_NOT_FOUND',404);}
        api_json_response(['ok'=>true]);
    }

    if ($method === 'GET' && $path === 'push/public-key') {
        api_current_user($db);
        $key=getenv('VAPID_PUBLIC_KEY')?:'';
        api_json_response(['ok'=>true,'configured'=>$key!=='','publicKey'=>$key?:null]);
    }

    if ($method === 'POST' && $path === 'push/subscriptions') {
        api_require_csrf();
        $user=api_current_user($db);
        $body=api_request_json();
        $subscription=$body['subscription']??[];
        if(!is_array($subscription))api_error('INVALID_PUSH_SUBSCRIPTION',422);
        $endpoint=trim((string)($subscription['endpoint']??''));
        $keys=$subscription['keys']??[];
        $p256dh=is_array($keys)?trim((string)($keys['p256dh']??'')):'';
        $authSecret=is_array($keys)?trim((string)($keys['auth']??'')):'';
        $pushHost=strtolower((string)parse_url($endpoint,PHP_URL_HOST));
        $trustedPushHost=in_array($pushHost,['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'],true)||preg_match('/(^|\\.)notify\\.windows\\.com$/',$pushHost)===1;
        if(!filter_var($endpoint,FILTER_VALIDATE_URL)||!str_starts_with($endpoint,'https://')||!$trustedPushHost||strlen($endpoint)>2048||$p256dh===''||$authSecret==='')api_error('INVALID_PUSH_SUBSCRIPTION',422);
        $now=api_now();
        $db->prepare('INSERT INTO academy_push_subscriptions(academy_id,user_id,endpoint,p256dh,auth_secret,created_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET academy_id=excluded.academy_id,user_id=excluded.user_id,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,updated_at=excluded.updated_at')
            ->execute([(int)$user['academy_id'],(int)$user['id'],$endpoint,$p256dh,$authSecret,$now,$now]);
        api_json_response(['ok'=>true,'stored'=>true],201);
    }

    if ($method === 'GET' && $path === 'hifz/overview') {
        $user=api_current_user($db);
        api_require_role($user,['principal','ustad']);
        $sql="SELECT u.id AS user_id,u.display_name,sp.roll,sp.level,sp.ustad_user_id,teacher.display_name AS ustad_name,
          (SELECT COUNT(*) FROM hifz_lessons l WHERE l.academy_id=u.academy_id AND l.student_user_id=u.id) AS lesson_total,
          (SELECT COUNT(*) FROM hifz_lessons l WHERE l.academy_id=u.academy_id AND l.student_user_id=u.id AND l.status='active') AS lesson_active,
          (SELECT COUNT(*) FROM hifz_lessons l WHERE l.academy_id=u.academy_id AND l.student_user_id=u.id AND l.status='completed') AS lesson_completed,
          (SELECT COUNT(*) FROM hifz_recitations r WHERE r.academy_id=u.academy_id AND r.student_user_id=u.id) AS submission_total,
          (SELECT COUNT(*) FROM hifz_recitations r WHERE r.academy_id=u.academy_id AND r.student_user_id=u.id AND r.status='submitted') AS submission_pending,
          (SELECT COUNT(*) FROM hifz_recitations r WHERE r.academy_id=u.academy_id AND r.student_user_id=u.id AND r.status='reviewed') AS submission_reviewed,
          (SELECT AVG(r.score) FROM hifz_recitations r WHERE r.academy_id=u.academy_id AND r.student_user_id=u.id AND r.score IS NOT NULL) AS average_score,
          (SELECT MAX(r.submitted_at) FROM hifz_recitations r WHERE r.academy_id=u.academy_id AND r.student_user_id=u.id) AS last_submission
          FROM users u JOIN student_profiles sp ON sp.user_id=u.id LEFT JOIN users teacher ON teacher.id=sp.ustad_user_id
          WHERE u.academy_id=? AND u.role='student' AND u.status='approved' AND sp.status='active'";
        $params=[(int)$user['academy_id']];
        if($user['role']==='ustad'){$sql.=' AND sp.ustad_user_id=?';$params[]=(int)$user['id'];}
        $sql.=' ORDER BY CAST(sp.roll AS INTEGER),u.display_name';
        $stmt=$db->prepare($sql);$stmt->execute($params);
        api_json_response(['ok'=>true,'items'=>$stmt->fetchAll()]);
    }

    if ($method === 'GET' && $path === 'hifz/progress') {
        $user=api_current_user($db);
        $studentId=$user['role']==='student'?(int)$user['id']:(int)($_GET['studentUserId']??0);
        if($studentId<=0)api_error('STUDENT_REQUIRED',422);
        if($user['role']==='ustad'){
            $check=$db->prepare('SELECT COUNT(*) FROM student_profiles WHERE user_id=? AND ustad_user_id=? AND status=\'active\'');
            $check->execute([$studentId,(int)$user['id']]);
            if((int)$check->fetchColumn()!==1)api_error('FORBIDDEN',403);
        }elseif(!in_array($user['role'],['student','principal'],true))api_error('FORBIDDEN',403);
        $student=$db->prepare("SELECT u.id,u.display_name,sp.roll,sp.ustad_user_id FROM users u JOIN student_profiles sp ON sp.user_id=u.id WHERE u.id=? AND u.academy_id=? AND u.role='student'");
        $student->execute([$studentId,(int)$user['academy_id']]);
        $profile=$student->fetch();if(!$profile)api_error('STUDENT_NOT_FOUND',404);
        $lessons=$db->prepare('SELECT COUNT(*) AS total,SUM(CASE WHEN status=\'active\' THEN 1 ELSE 0 END) AS active,SUM(CASE WHEN status=\'completed\' THEN 1 ELSE 0 END) AS completed FROM hifz_lessons WHERE academy_id=? AND student_user_id=?');
        $lessons->execute([(int)$user['academy_id'],$studentId]);
        $recitations=$db->prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN status='submitted' THEN 1 ELSE 0 END) AS pending,SUM(CASE WHEN status='reviewed' THEN 1 ELSE 0 END) AS reviewed,SUM(CASE WHEN status='needs_revision' THEN 1 ELSE 0 END) AS needs_revision,AVG(score) AS average_score,MAX(submitted_at) AS last_submission FROM hifz_recitations WHERE academy_id=? AND student_user_id=?");
        $recitations->execute([(int)$user['academy_id'],$studentId]);
        $history=$db->prepare('SELECT r.id,r.status,r.score,r.submitted_at,r.reviewed_at,r.review_note,l.lesson_type,l.surah_id,l.from_ayah,l.to_ayah FROM hifz_recitations r JOIN hifz_lessons l ON l.id=r.lesson_id WHERE r.academy_id=? AND r.student_user_id=? ORDER BY r.submitted_at DESC LIMIT 50');
        $history->execute([(int)$user['academy_id'],$studentId]);
        api_json_response(['ok'=>true,'student'=>$profile,'lessons'=>$lessons->fetch(),'recitations'=>$recitations->fetch(),'history'=>$history->fetchAll()]);
    }

    if ($method === 'POST' && $path === 'hifz/live-pass') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad']);
        $body = api_request_json();
        $studentId = (int) ($body['studentUserId'] ?? 0);
        $score = (int) ($body['score'] ?? 0);
        $nextSurah = (int) ($body['nextSurahId'] ?? 0);
        $nextFrom = (int) ($body['nextFromAyah'] ?? 0);
        $nextTo = (int) ($body['nextToAyah'] ?? 0);
        $note = trim((string) ($body['note'] ?? ''));
        if ($studentId <= 0 || $score < 0 || $score > 100 || api_text_length($note) > 1000) {
            api_error('INVALID_LIVE_PASS', 422);
        }

        $student = $db->prepare("SELECT u.id FROM users u JOIN student_profiles sp ON sp.user_id=u.id WHERE u.id=? AND u.academy_id=? AND u.role='student' AND u.status='approved' AND sp.status='active' AND (?='principal' OR sp.ustad_user_id=?)");
        $student->execute([$studentId, (int) $user['academy_id'], $user['role'], (int) $user['id']]);
        if (!$student->fetch()) api_error('STUDENT_NOT_ASSIGNED', 403);

        $lesson = $db->prepare("SELECT * FROM hifz_lessons WHERE academy_id=? AND student_user_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1");
        $lesson->execute([(int) $user['academy_id'], $studentId]);
        $active = $lesson->fetch();
        if (!$active) api_error('ACTIVE_LESSON_NOT_FOUND', 404);

        $subject = in_array(($active['subject'] ?? 'hifz'), ['qaida', 'quran', 'hifz'], true)
            ? (string) $active['subject']
            : 'hifz';
        $nextQaidaLessonNumber = null;
        if ($subject === 'qaida') {
            $nextQaidaLessonNumber = max(1, (int) ($active['qaida_lesson_number'] ?? 1) + 1);
            // Qaida assignments use the shared lesson table but do not advance Quran ayah ranges.
            $nextSurah = (int) $active['surah_id'];
            $nextFrom = (int) $active['from_ayah'];
            $nextTo = (int) $active['to_ayah'];
        } elseif (
            $nextSurah < 1 || $nextSurah > 114 ||
            $nextFrom < 1 || $nextTo < $nextFrom || $nextTo > 286
        ) {
            api_error('INVALID_LIVE_PASS', 422);
        }

        $now = api_now();
        $db->beginTransaction();
        $db->prepare("INSERT INTO hifz_recitations(academy_id,lesson_id,student_user_id,transcript,student_note,status,submitted_at,reviewed_by,reviewed_at,review_note,score) VALUES(?,?,?,NULL,?,'reviewed',?,?,?,?,?)")
            ->execute([(int) $user['academy_id'], (int) $active['id'], $studentId, 'Live class pass completed', $now, (int) $user['id'], $now, $note ?: 'Live pass completed', $score]);
        $recitationId = (int) $db->lastInsertId();

        $db->prepare("UPDATE hifz_lessons SET status='completed',updated_at=? WHERE id=? AND academy_id=?")
            ->execute([$now, (int) $active['id'], (int) $user['academy_id']]);

        $nextNotes = trim((string) ($active['notes'] ?? ''));
        if ($nextNotes === '') $nextNotes = 'Live class next assignment';
        // Preserve the established Hifz flow (new Sabaq); Qaida and Quran retain their assigned lesson type.
        $nextLessonType = $subject === 'hifz' ? 'new_sabaq' : (string) $active['lesson_type'];
        $db->prepare("INSERT INTO hifz_lessons(academy_id,student_user_id,assigned_by,lesson_type,surah_id,from_ayah,to_ayah,due_date,notes,status,created_at,updated_at,subject,qaida_lesson_number) VALUES(?,?,?,?,?,?,?,NULL,?,'active',?,?,?,?)")
            ->execute([
                (int) $user['academy_id'],
                $studentId,
                (int) $user['id'],
                $nextLessonType,
                $nextSurah,
                $nextFrom,
                $nextTo,
                $nextNotes,
                $now,
                $now,
                $subject,
                $nextQaidaLessonNumber,
            ]);
        $nextLessonId = (int) $db->lastInsertId();
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'hifz.live_pass_completed', 'hifz_recitation', (string) $recitationId, [
            'studentUserId' => $studentId,
            'completedLessonId' => (int) $active['id'],
            'nextLessonId' => $nextLessonId,
            'subject' => $subject,
            'nextQaidaLessonNumber' => $nextQaidaLessonNumber,
            'score' => $score,
        ]);
        $db->commit();
        api_json_response([
            'ok' => true,
            'recitationId' => $recitationId,
            'completedLessonId' => (int) $active['id'],
            'nextLessonId' => $nextLessonId,
            'subject' => $subject,
            'qaidaLessonNumber' => $nextQaidaLessonNumber,
        ], 201);
    }

    if ($method === 'GET' && $path === 'hifz/live-rooms') {
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad', 'student']);
        $academyId = (int) $user['academy_id'];
        $staleBefore = gmdate('Y-m-d\\TH:i:s\\Z', time() - 180);
        $db->prepare(
            'UPDATE hifz_live_rooms SET is_live=0, updated_at=?
             WHERE academy_id=? AND is_live=1 AND (last_heartbeat IS NULL OR last_heartbeat < ?)'
        )->execute([api_now(), $academyId, $staleBefore]);

        $baseSql = 'SELECT u.id AS ustad_user_id, u.display_name AS ustad_name,
                           COALESCE(r.is_live,0) AS is_live, r.started_at, r.last_heartbeat
                    FROM users u
                    JOIN ustad_profiles up ON up.user_id=u.id
                    LEFT JOIN hifz_live_rooms r ON r.academy_id=u.academy_id AND r.ustad_user_id=u.id
                    WHERE u.academy_id=? AND u.role=\'ustad\'
                      AND u.status=\'approved\' AND up.status=\'active\'';
        $params = [$academyId];
        if ($user['role'] === 'ustad') {
            $baseSql .= ' AND u.id=?';
            $params[] = (int) $user['id'];
        } elseif ($user['role'] === 'student') {
            $assignment = $db->prepare(
                "SELECT ustad_user_id FROM student_profiles
                 WHERE user_id=? AND status='active' AND ustad_user_id IS NOT NULL"
            );
            $assignment->execute([(int) $user['id']]);
            $assignedUstadId = (int) ($assignment->fetchColumn() ?: 0);
            if ($assignedUstadId <= 0) api_json_response(['ok'=>true,'items'=>[]]);
            $baseSql .= ' AND u.id=?';
            $params[] = $assignedUstadId;
        }
        $baseSql .= ' ORDER BY u.display_name COLLATE NOCASE';
        $stmt = $db->prepare($baseSql);
        $stmt->execute($params);
        $items = array_map(static function (array $row): array {
            $row['ustad_user_id'] = (int) $row['ustad_user_id'];
            $row['is_live'] = (bool) $row['is_live'];
            return $row;
        }, $stmt->fetchAll());
        api_json_response(['ok'=>true,'items'=>$items]);
    }

    // Authenticated, tenant-scoped Jitsi credentials for the dedicated Hifz audio room.
    if ($method === 'GET' && count($segments) === 4 &&
        $segments[0] === 'hifz' && $segments[1] === 'live-rooms' &&
        ctype_digit($segments[2]) && $segments[3] === 'room') {
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad', 'student']);
        $academyId = (int) $user['academy_id'];
        $ustadId = (int) $segments[2];
        if ($user['role'] === 'ustad' && $ustadId !== (int) $user['id']) {
            api_error('FORBIDDEN', 403);
        }
        $ustadCheck = $db->prepare(
            "SELECT u.id FROM users u JOIN ustad_profiles up ON up.user_id=u.id
             WHERE u.id=? AND u.academy_id=? AND u.role='ustad'
               AND u.status='approved' AND up.status='active'"
        );
        $ustadCheck->execute([$ustadId, $academyId]);
        if (!$ustadCheck->fetchColumn()) api_error('USTAD_NOT_ACTIVE', 404);
        if ($user['role'] === 'student') {
            $assignment = $db->prepare(
                "SELECT sp.ustad_user_id FROM student_profiles sp
                 WHERE sp.user_id=? AND sp.status='active'"
            );
            $assignment->execute([(int) $user['id']]);
            if ((int) ($assignment->fetchColumn() ?: 0) !== $ustadId) {
                api_error('HIFZ_ROOM_NOT_ASSIGNED', 403);
            }
        }
        $live = $db->prepare(
            'SELECT is_live,last_heartbeat FROM hifz_live_rooms
             WHERE academy_id=? AND ustad_user_id=?'
        );
        $live->execute([$academyId, $ustadId]);
        $liveRow = $live->fetch();
        $freshAfter = gmdate('Y-m-d\\TH:i:s\\Z', time() - 180);
        if (!$liveRow || !(int) $liveRow['is_live'] ||
            empty($liveRow['last_heartbeat']) || $liveRow['last_heartbeat'] < $freshAfter) {
            api_error('HIFZ_ROOM_NOT_LIVE', 409);
        }
        $academy = api_get_academy($db, $academyId);
        $configuredDomain = trim(getenv('JITSI_DOMAIN') ?: '');
        $configuredAppId = trim(getenv('JITSI_APP_ID') ?: '');
        $configuredSecret = trim(getenv('JITSI_APP_SECRET') ?: '');
        if ($configuredDomain === '' || $configuredAppId === '' || $configuredSecret === '') {
            api_error('JITSI_AUDIO_AUTH_NOT_CONFIGURED', 503);
        }
        $domain = preg_replace('/[^a-z0-9.-]/i', '', $configuredDomain);
        $roomName = 'TadabburHifz-' . preg_replace('/[^a-zA-Z0-9_-]/', '', (string) $academy['code']) . '-' . $ustadId;
        $token = api_jitsi_token($user, $domain, $roomName);
        if ($token === null) api_error('JITSI_AUDIO_AUTH_NOT_CONFIGURED', 503);
        $roomUrl = 'https://' . $domain . '/' . rawurlencode($roomName) . '?jwt=' . rawurlencode($token);
        $roomUrl .= '#config.startAudioOnly=true&config.startWithVideoMuted=true&config.startWithAudioMuted='
            . ($user['role'] === 'principal' ? 'true' : 'false')
            . '&config.prejoinPageEnabled=false&config.disableDeepLinking=true';
        api_json_response(['ok'=>true,'roomUrl'=>$roomUrl,'roomName'=>$roomName,'audioOnly'=>true]);
    }

    if ($method === 'POST' && count($segments) === 5 &&
        $segments[0] === 'hifz' && $segments[1] === 'live-rooms' &&
        ctype_digit($segments[2]) && $segments[3] === 'presence' &&
        in_array($segments[4], ['join','heartbeat','leave'], true)) {
        api_require_csrf();
        $user=api_current_user($db);api_require_role($user,['student']);
        $ustadId=(int)$segments[2];$action=$segments[4];$academyId=(int)$user['academy_id'];$studentId=(int)$user['id'];$now=api_now();
        $assignment=$db->prepare("SELECT sp.ustad_user_id FROM student_profiles sp JOIN users su ON su.id=sp.user_id WHERE sp.user_id=? AND su.academy_id=? AND sp.status='active'");
        $assignment->execute([$studentId,$academyId]);
        if((int)($assignment->fetchColumn()?:0)!==$ustadId)api_error('HIFZ_ROOM_NOT_ASSIGNED',403);
        if($action!=='leave'){
            $room=$db->prepare("SELECT is_live,last_heartbeat FROM hifz_live_rooms WHERE academy_id=? AND ustad_user_id=?");
            $room->execute([$academyId,$ustadId]);$roomRow=$room->fetch();
            $freshAfter=gmdate('Y-m-d\\TH:i:s\\Z',time()-180);
            if(!$roomRow||!(int)$roomRow['is_live']||empty($roomRow['last_heartbeat'])||$roomRow['last_heartbeat']<$freshAfter)api_error('HIFZ_ROOM_NOT_LIVE',409);
        }
        if($action==='join'){
            $existing=$db->prepare('SELECT id FROM hifz_live_attendance WHERE academy_id=? AND ustad_user_id=? AND student_user_id=? AND left_at IS NULL');
            $existing->execute([$academyId,$ustadId,$studentId]);$row=$existing->fetch();
            if($row){$attendanceId=(int)$row['id'];$db->prepare('UPDATE hifz_live_attendance SET last_seen_at=?,updated_at=? WHERE id=?')->execute([$now,$now,$attendanceId]);}
            else{
                $db->prepare('INSERT INTO hifz_live_attendance(academy_id,ustad_user_id,student_user_id,joined_at,last_seen_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING')->execute([$academyId,$ustadId,$studentId,$now,$now,$now,$now]);
                $existing->execute([$academyId,$ustadId,$studentId]);$row=$existing->fetch();
                if(!$row)api_error('HIFZ_ATTENDANCE_CREATE_FAILED',500);
                $attendanceId=(int)$row['id'];
            }
            api_audit($db,$academyId,$studentId,'hifz.room_presence_joined','hifz_live_attendance',(string)$attendanceId,['ustadUserId'=>$ustadId]);
            api_json_response(['ok'=>true,'attendanceId'=>$attendanceId,'presence'=>'joined']);
        }
        if($action==='heartbeat'){
            $stmt=$db->prepare('UPDATE hifz_live_attendance SET last_seen_at=?,updated_at=? WHERE academy_id=? AND ustad_user_id=? AND student_user_id=? AND left_at IS NULL');
            $stmt->execute([$now,$now,$academyId,$ustadId,$studentId]);
            if($stmt->rowCount()===0)api_error('HIFZ_ATTENDANCE_JOIN_NOT_FOUND',404);
            api_json_response(['ok'=>true,'presence'=>'active']);
        }
        $existing=$db->prepare('SELECT id,joined_at FROM hifz_live_attendance WHERE academy_id=? AND ustad_user_id=? AND student_user_id=? AND left_at IS NULL');
        $existing->execute([$academyId,$ustadId,$studentId]);$row=$existing->fetch();
        if(!$row)api_json_response(['ok'=>true,'alreadyLeft'=>true]);
        $seconds=max(0,(new DateTimeImmutable($now,new DateTimeZone('UTC')))->getTimestamp()-(new DateTimeImmutable((string)$row['joined_at'],new DateTimeZone('UTC')))->getTimestamp());
        $db->prepare('UPDATE hifz_live_attendance SET left_at=?,last_seen_at=?,duration_seconds=?,updated_at=? WHERE id=?')->execute([$now,$now,$seconds,$now,(int)$row['id']]);
        api_audit($db,$academyId,$studentId,'hifz.room_presence_left','hifz_live_attendance',(string)$row['id'],['ustadUserId'=>$ustadId,'durationSeconds'=>$seconds]);
        api_json_response(['ok'=>true,'presence'=>'left','durationSeconds'=>$seconds]);
    }

    if ($method === 'POST' && count($segments) === 4 &&
        $segments[0] === 'hifz' && $segments[1] === 'live-rooms' &&
        ctype_digit($segments[2]) && $segments[3] === 'heartbeat') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['ustad']);
        $ustadId = (int) $segments[2];
        if ($ustadId !== (int) $user['id']) api_error('FORBIDDEN', 403);
        $activeUstad = $db->prepare(
            "SELECT COUNT(*) FROM users u JOIN ustad_profiles up ON up.user_id=u.id
             WHERE u.id=? AND u.academy_id=? AND u.role='ustad'
               AND u.status='approved' AND up.status='active'"
        );
        $activeUstad->execute([$ustadId,(int) $user['academy_id']]);
        if ((int) $activeUstad->fetchColumn() !== 1) api_error('USTAD_NOT_ACTIVE', 403);
        $now = api_now();
        $stmt = $db->prepare(
            'UPDATE hifz_live_rooms SET last_heartbeat=?, updated_at=?
             WHERE academy_id=? AND ustad_user_id=? AND is_live=1'
        );
        $stmt->execute([$now,$now,(int) $user['academy_id'],$ustadId]);
        api_json_response(['ok'=>true,'live'=>$stmt->rowCount() > 0]);
    }

    if ($method === 'POST' && count($segments) === 3 &&
        $segments[0] === 'hifz' && $segments[1] === 'live-rooms' && ctype_digit($segments[2])) {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['ustad']);
        $ustadId = (int) $segments[2];
        if ($ustadId !== (int) $user['id']) api_error('FORBIDDEN', 403);
        $activeUstad = $db->prepare(
            "SELECT COUNT(*) FROM users u JOIN ustad_profiles up ON up.user_id=u.id
             WHERE u.id=? AND u.academy_id=? AND u.role='ustad'
               AND u.status='approved' AND up.status='active'"
        );
        $activeUstad->execute([$ustadId,(int) $user['academy_id']]);
        if ((int) $activeUstad->fetchColumn() !== 1) api_error('USTAD_NOT_ACTIVE', 403);
        $body = api_request_json();
        if (!array_key_exists('isLive', $body) || !is_bool($body['isLive'])) {
            api_error('INVALID_LIVE_ROOM_STATE', 422);
        }
        $now = api_now();
        $isLive = $body['isLive'];
        $stmt = $db->prepare(
            'INSERT INTO hifz_live_rooms(academy_id,ustad_user_id,is_live,started_at,last_heartbeat,updated_at)
             VALUES(?,?,?,?,?,?)
             ON CONFLICT(academy_id,ustad_user_id) DO UPDATE SET
               is_live=excluded.is_live,
               started_at=CASE
                 WHEN excluded.is_live=1 AND hifz_live_rooms.is_live=0 THEN excluded.started_at
                 WHEN excluded.is_live=0 THEN NULL
                 ELSE hifz_live_rooms.started_at
               END,
               last_heartbeat=excluded.last_heartbeat,
               updated_at=excluded.updated_at'
        );
        $stmt->execute([(int) $user['academy_id'],$ustadId,$isLive?1:0,$isLive?$now:null,$now,$now]);
        if(!$isLive){
            $openRows=$db->prepare('SELECT id,joined_at FROM hifz_live_attendance WHERE academy_id=? AND ustad_user_id=? AND left_at IS NULL');
            $openRows->execute([(int)$user['academy_id'],$ustadId]);
            foreach($openRows->fetchAll() as $openRow){
                $closedAt=$now;$seconds=max(0,(new DateTimeImmutable($closedAt,new DateTimeZone('UTC')))->getTimestamp()-(new DateTimeImmutable((string)$openRow['joined_at'],new DateTimeZone('UTC')))->getTimestamp());
                $db->prepare('UPDATE hifz_live_attendance SET left_at=?,last_seen_at=?,duration_seconds=?,updated_at=? WHERE id=? AND left_at IS NULL')->execute([$closedAt,$closedAt,$seconds,$closedAt,(int)$openRow['id']]);
            }
        }
        api_audit($db,(int) $user['academy_id'],(int) $user['id'],
            $isLive?'hifz.live_room_started':'hifz.live_room_stopped',
            'hifz_live_room',(string) $ustadId,['isLive'=>$isLive]);
        api_json_response(['ok'=>true,'ustadUserId'=>$ustadId,'isLive'=>$isLive]);
    }

    if ($method === 'GET' && $path === 'hifz/lessons') {
        $user = api_current_user($db);
        $sql = 'SELECT l.*, student.display_name AS student_name, sp.roll AS student_roll, teacher.display_name AS ustad_name
                FROM hifz_lessons l
                JOIN users student ON student.id = l.student_user_id
                LEFT JOIN student_profiles sp ON sp.user_id = l.student_user_id
                LEFT JOIN users teacher ON teacher.id = l.assigned_by
                WHERE l.academy_id = ?';
        $params = [(int) $user['academy_id']];
        if ($user['role'] === 'student') {
            $sql .= ' AND l.student_user_id = ?';
            $params[] = (int) $user['id'];
        } elseif ($user['role'] === 'ustad') {
            $sql .= ' AND EXISTS (SELECT 1 FROM student_profiles sp WHERE sp.user_id = l.student_user_id AND sp.ustad_user_id = ?)';
            $params[] = (int) $user['id'];
        } elseif ($user['role'] !== 'principal') {
            api_error('FORBIDDEN', 403);
        }
        if (isset($_GET['studentUserId']) && $user['role'] !== 'student') {
            $sql .= ' AND l.student_user_id = ?';
            $params[] = (int) $_GET['studentUserId'];
        }
        $sql .= ' ORDER BY l.created_at DESC, l.id DESC';
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        api_json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST' && $path === 'hifz/lessons') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad']);
        $body = api_request_json();
        $studentId = (int) ($body['studentUserId'] ?? 0);
        $subject = (string) ($body['subject'] ?? 'hifz');
        $type = (string) ($body['lessonType'] ?? 'new_sabaq');
        $surah = (int) ($body['surahId'] ?? 1);
        $from = (int) ($body['fromAyah'] ?? 1);
        $to = (int) ($body['toAyah'] ?? 1);
        $qaidaLesson = (int) ($body['qaidaLessonNumber'] ?? 0);
        $due = trim((string) ($body['dueDate'] ?? ''));
        $notes = trim((string) ($body['notes'] ?? ''));
        $validSubject = in_array($subject, ['qaida', 'quran', 'hifz'], true);
        $validRange = $surah >= 1 && $surah <= 114 && $from >= 1 && $to >= $from && $to <= 286;
        $validCurriculum = $subject === 'qaida'
            ? ($qaidaLesson >= 1 && $qaidaLesson <= 1000)
            : ($validRange && in_array($type, ['new_sabaq', 'sabqi', 'amukhta'], true));
        if ($studentId <= 0 || !$validSubject || !$validCurriculum ||
            ($due !== '' && !preg_match('/^\\d{4}-\\d{2}-\\d{2}$/', $due)) ||
            api_text_length($notes) > 1000) {
            api_error('INVALID_ACADEMY_LESSON', 422);
        }

        $academyId = (int) $user['academy_id'];
        $studentCheck = $db->prepare(
            "SELECT sp.ustad_user_id FROM users u
             JOIN student_profiles sp ON sp.user_id = u.id
             WHERE u.id = ? AND u.academy_id = ? AND u.role = 'student'
               AND u.status = 'approved' AND sp.status = 'active'
               AND (? = 'principal' OR sp.ustad_user_id = ?)"
        );
        $studentCheck->execute([$studentId, $academyId, $user['role'], (int) $user['id']]);
        $studentRow = $studentCheck->fetch();
        if (!$studentRow) api_error('STUDENT_NOT_ASSIGNED', 403);

        // A Principal assigning Qaida also selects the responsible Ustad.
        // Validate both records in this tenant before changing either one.
        $ustadId = null;
        if ($subject === 'qaida' && $user['role'] === 'principal') {
            $ustadId = (int) ($body['ustadUserId'] ?? 0);
            if ($ustadId <= 0) api_error('QAIDA_USTAD_REQUIRED', 422);
            $ustadCheck = $db->prepare(
                "SELECT COUNT(*) FROM users u JOIN ustad_profiles p ON p.user_id = u.id
                 WHERE u.id = ? AND u.academy_id = ? AND u.role = 'ustad'
                   AND u.status = 'approved' AND p.status = 'active'"
            );
            $ustadCheck->execute([$ustadId, $academyId]);
            if ((int) $ustadCheck->fetchColumn() !== 1) api_error('USTAD_NOT_AVAILABLE', 422);
        }

        $now = api_now();
        $db->beginTransaction();
        if ($ustadId !== null) {
            $previousUstadId = $studentRow['ustad_user_id'] !== null ? (int) $studentRow['ustad_user_id'] : null;
            if ($previousUstadId !== $ustadId) {
                $db->prepare('UPDATE student_assignments SET ended_at = ? WHERE student_user_id = ? AND ended_at IS NULL')
                    ->execute([$now, $studentId]);
                $db->prepare('UPDATE student_profiles SET ustad_user_id = ? WHERE user_id = ?')
                    ->execute([$ustadId, $studentId]);
                $db->prepare(
                    'INSERT INTO student_assignments(academy_id,student_user_id,ustad_user_id,level,assigned_by,started_at)
                     SELECT ?, ?, ?, level, ?, ? FROM student_profiles WHERE user_id = ?'
                )->execute([$academyId, $studentId, $ustadId, (int) $user['id'], $now, $studentId]);
            }
        }

        // Exactly one active curriculum per student: Qaida, Quran, or Hifz.
        // Older assignments remain in the database as history, but are no longer current.
        $db->prepare(
            "UPDATE hifz_lessons SET status = 'cancelled', updated_at = ?
             WHERE academy_id = ? AND student_user_id = ? AND status = 'active'"
        )->execute([$now, $academyId, $studentId]);

        $stmt = $db->prepare(
            'INSERT INTO hifz_lessons(academy_id,student_user_id,assigned_by,lesson_type,surah_id,from_ayah,to_ayah,due_date,notes,status,created_at,updated_at,subject,qaida_lesson_number)
             VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        );
        $stmt->execute([$academyId, $studentId, (int) $user['id'], $type, $surah, $from, $to, $due ?: null, $notes ?: null, 'active', $now, $now, $subject, $subject === 'qaida' ? $qaidaLesson : null]);
        $id = (int) $db->lastInsertId();
        api_audit($db, $academyId, (int) $user['id'], 'hifz.lesson_assigned', 'hifz_lesson', (string) $id, [
            'studentUserId' => $studentId, 'subject' => $subject, 'lessonType' => $type,
            'qaidaLessonNumber' => $qaidaLesson ?: null, 'surahId' => $surah,
            'fromAyah' => $from, 'toAyah' => $to, 'ustadUserId' => $ustadId,
        ]);
        $db->commit();
        api_json_response(['ok' => true, 'lessonId' => $id, 'studentUserId' => $studentId, 'subject' => $subject], 201);
    }

    if ($method === 'PATCH' && count($segments) === 3 && $segments[0] === 'hifz' && $segments[1] === 'lessons' && ctype_digit($segments[2])) {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad']);
        $lessonId = (int) $segments[2];
        $body = api_request_json();
        $status = (string) ($body['status'] ?? '');
        if (!in_array($status, ['active', 'completed', 'cancelled'], true)) api_error('INVALID_LESSON_STATUS', 422);
        $sql = 'SELECT l.student_user_id FROM hifz_lessons l WHERE l.id = ? AND l.academy_id = ?';
        $params = [$lessonId, (int) $user['academy_id']];
        if ($user['role'] === 'ustad') {
            $sql .= ' AND EXISTS (SELECT 1 FROM student_profiles sp WHERE sp.user_id = l.student_user_id AND sp.ustad_user_id = ?)';
            $params[] = (int) $user['id'];
        }
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        if (!$stmt->fetch()) api_error('LESSON_NOT_FOUND', 404);
        $db->prepare('UPDATE hifz_lessons SET status = ?, updated_at = ? WHERE id = ?')
            ->execute([$status, api_now(), $lessonId]);
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'hifz.lesson_updated', 'hifz_lesson', (string) $lessonId, ['status' => $status]);
        api_json_response(['ok' => true, 'lessonId' => $lessonId, 'status' => $status]);
    }

    if ($method === 'GET' && $path === 'hifz/recitations') {
        $user = api_current_user($db);
        $sql = 'SELECT r.*, l.lesson_type, l.subject, l.qaida_lesson_number, l.surah_id, l.from_ayah, l.to_ayah,
                       student.display_name AS student_name, sp.roll AS student_roll, reviewer.display_name AS reviewer_name
                FROM hifz_recitations r
                JOIN hifz_lessons l ON l.id = r.lesson_id
                JOIN users student ON student.id = r.student_user_id
                LEFT JOIN student_profiles sp ON sp.user_id = r.student_user_id
                LEFT JOIN users reviewer ON reviewer.id = r.reviewed_by
                WHERE r.academy_id = ?';
        $params = [(int) $user['academy_id']];
        if ($user['role'] === 'student') {
            $sql .= ' AND r.student_user_id = ?';
            $params[] = (int) $user['id'];
        } elseif ($user['role'] === 'ustad') {
            $sql .= ' AND EXISTS (SELECT 1 FROM student_profiles sp WHERE sp.user_id = r.student_user_id AND sp.ustad_user_id = ?)';
            $params[] = (int) $user['id'];
        } elseif ($user['role'] !== 'principal') {
            api_error('FORBIDDEN', 403);
        }
        $sql .= ' ORDER BY r.submitted_at DESC, r.id DESC';
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $items = $stmt->fetchAll();
        foreach ($items as &$item) {
            $marks = $db->prepare('SELECT category, ayah_number, word_position, note FROM hifz_review_marks WHERE recitation_id = ? ORDER BY id');
            $marks->execute([(int) $item['id']]);
            $item['marks'] = $marks->fetchAll();
        }
        unset($item);
        api_json_response(['ok' => true, 'items' => $items]);
    }

    if ($method === 'POST' && $path === 'hifz/recitations') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['student']);
        $body = api_request_json();
        $lessonId = (int) ($body['lessonId'] ?? 0);
        $audioId = trim((string) ($body['audioId'] ?? ''));
        $transcript = trim((string) ($body['transcript'] ?? ''));
        $note = trim((string) ($body['studentNote'] ?? ''));
        $peekCount = (int) ($body['peekCount'] ?? 0);
        $hiddenMushafUsed = !empty($body['hiddenMushafUsed']) ? 1 : 0;
        $hidePercentUsed = (int) ($body['hidePercentUsed'] ?? 0);
        $durationSec = (int) ($body['durationSec'] ?? 0);
        $fileSizeKb = (int) ($body['fileSizeKb'] ?? 0);
        $audioSourceType = (string) ($body['audioSourceType'] ?? 'recorded');
        if ($lessonId <= 0 || api_text_length($transcript) > 4000 || api_text_length($note) > 1000 ||
            $peekCount < 0 || $peekCount > 10000 ||
            !in_array($hidePercentUsed, [0, 20, 50, 100], true) ||
            $durationSec < 0 || $durationSec > 7200 ||
            $fileSizeKb < 0 || $fileSizeKb > 30720 ||
            !in_array($audioSourceType, ['recorded', 'sample'], true)) {
            api_error('INVALID_RECITATION', 422);
        }
        $lesson = $db->prepare(
            "SELECT id FROM hifz_lessons WHERE id = ? AND academy_id = ? AND student_user_id = ? AND status = 'active'"
        );
        $lesson->execute([$lessonId, (int) $user['academy_id'], (int) $user['id']]);
        if (!$lesson->fetch()) api_error('LESSON_NOT_FOUND', 404);
        if ($audioId !== '') {
            $audio = $db->prepare('SELECT COUNT(*) FROM audio_files WHERE id = ? AND academy_id = ? AND uploaded_by = ? AND deleted_at IS NULL');
            $audio->execute([$audioId, (int) $user['academy_id'], (int) $user['id']]);
            if ((int) $audio->fetchColumn() !== 1) api_error('AUDIO_NOT_FOUND', 404);
        }
        $stmt = $db->prepare(
            "INSERT INTO hifz_recitations(
                academy_id,lesson_id,student_user_id,audio_id,transcript,student_note,status,submitted_at,
                peek_count,hidden_mushaf_used,hide_percent_used,duration_sec,file_size_kb,audio_source_type
             ) VALUES(?,?,?,?,?,?, 'submitted', ?,?,?,?,?,?,?)"
        );
        $stmt->execute([
            (int) $user['academy_id'], $lessonId, (int) $user['id'], $audioId ?: null,
            $transcript ?: null, $note ?: null, api_now(), $peekCount, $hiddenMushafUsed,
            $hidePercentUsed, $durationSec, $fileSizeKb, $audioSourceType,
        ]);
        $id = (int) $db->lastInsertId();
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'hifz.recitation_submitted', 'hifz_recitation', (string) $id, [
            'lessonId' => $lessonId, 'audioId' => $audioId ?: null,
            'peekCount' => $peekCount, 'hiddenMushafUsed' => (bool) $hiddenMushafUsed,
            'hidePercentUsed' => $hidePercentUsed, 'durationSec' => $durationSec,
            'fileSizeKb' => $fileSizeKb, 'audioSourceType' => $audioSourceType,
        ]);
        api_json_response(['ok' => true, 'recitationId' => $id], 201);
    }

    if ($method === 'POST' && count($segments) === 4 && $segments[0] === 'hifz' && $segments[1] === 'recitations' && ctype_digit($segments[2]) && $segments[3] === 'listened') {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['ustad']);
        $recitationId = (int) $segments[2];
        $stmt = $db->prepare(
            "SELECT r.status, r.listened_at FROM hifz_recitations r
             WHERE r.id = ? AND r.academy_id = ?
               AND EXISTS (SELECT 1 FROM student_profiles sp WHERE sp.user_id = r.student_user_id AND sp.ustad_user_id = ?)"
        );
        $stmt->execute([$recitationId, (int) $user['academy_id'], (int) $user['id']]);
        $recitation = $stmt->fetch();
        if (!$recitation) api_error('RECITATION_NOT_FOUND', 404);
        if ($recitation['status'] !== 'submitted') api_error('RECITATION_ALREADY_REVIEWED', 409);
        $listenedAt = $recitation['listened_at'] ?: api_now();
        if (!$recitation['listened_at']) {
            $db->prepare('UPDATE hifz_recitations SET listened_at = ? WHERE id = ? AND listened_at IS NULL')
                ->execute([$listenedAt, $recitationId]);
            api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'hifz.recitation_listened', 'hifz_recitation', (string) $recitationId, ['listenedAt' => $listenedAt]);
        }
        api_json_response(['ok' => true, 'recitationId' => $recitationId, 'listenedAt' => $listenedAt]);
    }

    if ($method === 'PATCH' && count($segments) === 3 && $segments[0] === 'hifz' && $segments[1] === 'recitations' && ctype_digit($segments[2])) {
        api_require_csrf();
        $user = api_current_user($db);
        api_require_role($user, ['principal', 'ustad']);
        $recitationId = (int) $segments[2];
        $body = api_request_json();
        $score = array_key_exists('score', $body) && $body['score'] !== null ? (int) $body['score'] : null;
        $status = (string) ($body['status'] ?? 'reviewed');
        $reviewNote = trim((string) ($body['reviewNote'] ?? ''));
        $marks = $body['marks'] ?? [];
        if (($score !== null && ($score < 0 || $score > 100)) ||
            !in_array($status, ['reviewed', 'needs_revision'], true) ||
            !is_array($marks) || count($marks) > 100 || api_text_length($reviewNote) > 2000) {
            api_error('INVALID_RECITATION_REVIEW', 422);
        }
        $sql = 'SELECT r.student_user_id FROM hifz_recitations r WHERE r.id = ? AND r.academy_id = ?';
        $params = [$recitationId, (int) $user['academy_id']];
        if ($user['role'] === 'ustad') {
            $sql .= ' AND EXISTS (SELECT 1 FROM student_profiles sp WHERE sp.user_id = r.student_user_id AND sp.ustad_user_id = ?)';
            $params[] = (int) $user['id'];
        }
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        if (!$stmt->fetch()) api_error('RECITATION_NOT_FOUND', 404);
        $db->beginTransaction();
        $db->prepare('UPDATE hifz_recitations SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ?, score = ? WHERE id = ?')
            ->execute([$status, (int) $user['id'], api_now(), $reviewNote ?: null, $score, $recitationId]);
        $db->prepare('DELETE FROM hifz_review_marks WHERE recitation_id = ?')->execute([$recitationId]);
        $insertMark = $db->prepare('INSERT INTO hifz_review_marks(recitation_id,category,ayah_number,word_position,note,created_at) VALUES(?,?,?,?,?,?)');
        foreach ($marks as $mark) {
            if (!is_array($mark)) api_error('INVALID_REVIEW_MARK', 422);
            $category = (string) ($mark['category'] ?? '');
            $markNote = trim((string) ($mark['note'] ?? ''));
            $ayah = isset($mark['ayahNumber']) ? (int) $mark['ayahNumber'] : null;
            $word = isset($mark['wordPosition']) ? (int) $mark['wordPosition'] : null;
            if (!in_array($category, ['tajwid', 'makhraj', 'hifz', 'fluency', 'other'], true) ||
                $markNote === '' || api_text_length($markNote) > 500 ||
                ($ayah !== null && $ayah < 1) || ($word !== null && $word < 1)) {
                $db->rollBack();
                api_error('INVALID_REVIEW_MARK', 422);
            }
            $insertMark->execute([$recitationId, $category, $ayah, $word, $markNote, api_now()]);
        }
        api_audit($db, (int) $user['academy_id'], (int) $user['id'], 'hifz.recitation_reviewed', 'hifz_recitation', (string) $recitationId, ['status' => $status, 'score' => $score, 'markCount' => count($marks)]);
        $db->commit();
        api_json_response(['ok' => true, 'recitationId' => $recitationId, 'status' => $status]);
    }

    api_error('ROUTE_NOT_FOUND', 404);
} catch (PDOException $e) {
    if ($db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    error_log('Tadabbur API database error: ' . $e->getMessage());
    if (str_contains($e->getMessage(), 'UNIQUE constraint failed')) {
        api_error('DUPLICATE_ACCOUNT_OR_VALUE', 409);
    }
    api_error('DATABASE_ERROR', 500);
} catch (Throwable $e) {
    if ($db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    error_log('Tadabbur API error: ' . $e->getMessage());
    api_error('INTERNAL_SERVER_ERROR', 500);
}
