<?php
declare(strict_types=1);

/**
 * Tenant-scoped daily Hajira register.
 * Roles: Principal (all active students), Ustad (currently assigned students),
 * Student (own records only).
 */

function api_daily_attendance_ensure_schema(PDO $db): void {
    $db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS student_daily_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    academy_id INTEGER NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
    student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attendance_date TEXT NOT NULL,
    attendance_slot TEXT NOT NULL DEFAULT 'daily',
    status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')),
    note TEXT,
    marked_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(academy_id, student_user_id, attendance_date, attendance_slot)
);
CREATE INDEX IF NOT EXISTS idx_daily_attendance_date
    ON student_daily_attendance(academy_id, attendance_date, attendance_slot);
CREATE INDEX IF NOT EXISTS idx_daily_attendance_student
    ON student_daily_attendance(academy_id, student_user_id, attendance_date);
SQL);
}

function api_daily_attendance_date(string $value): string {
    $value = trim($value);
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    $errors = DateTimeImmutable::getLastErrors();
    if (!$date || ($errors && ($errors['warning_count'] > 0 || $errors['error_count'] > 0)) ||
        $date->format('Y-m-d') !== $value) {
        api_error('INVALID_ATTENDANCE_DATE', 422);
    }
    return $value;
}

function api_daily_attendance_slot(string $value): string {
    $value = strtolower(trim($value));
    if (!preg_match('/^[a-z][a-z0-9_-]{0,19}$/', $value)) {
        api_error('INVALID_ATTENDANCE_SLOT', 422);
    }
    return $value;
}

/** Return an SQL fragment and positional parameters for the authenticated role. */
function api_daily_attendance_scope(array $user): array {
    $role = (string) $user['role'];
    $userId = (int) $user['id'];
    if ($role === 'principal') return ['', []];
    if ($role === 'student') return [' AND u.id = ?', [$userId]];
    if ($role === 'ustad') {
        return [
            " AND (sp.ustad_user_id = ? OR EXISTS (
                SELECT 1 FROM student_assignments sa
                WHERE sa.academy_id = u.academy_id
                  AND sa.student_user_id = u.id
                  AND sa.ustad_user_id = ?
                  AND sa.ended_at IS NULL
            ))",
            [$userId, $userId],
        ];
    }
    api_error('FORBIDDEN', 403);
}

function api_daily_attendance_report(PDO $db, array $user, string $month, string $slot): array {
    if (!preg_match('/^\\d{4}-\\d{2}$/', $month)) api_error('INVALID_ATTENDANCE_MONTH', 422);
    $start = $month . '-01';
    $startDate = DateTimeImmutable::createFromFormat('!Y-m-d', $start);
    if (!$startDate || $startDate->format('Y-m-d') !== $start) api_error('INVALID_ATTENDANCE_MONTH', 422);
    $end = $startDate->modify('+1 month')->format('Y-m-d');
    $academyId = (int) $user['academy_id'];
    [$scopeSql, $scopeParams] = api_daily_attendance_scope($user);
    $slotSql = $slot === 'all' ? '' : ' AND d.attendance_slot = ?';

    // Start from active students so the report also shows students with zero recorded attendance.
    $summaryParams = [$start, $end];
    if ($slot !== 'all') $summaryParams[] = $slot;
    $summaryParams[] = $academyId;
    if ($scopeParams) array_push($summaryParams, ...$scopeParams);
    $stmt = $db->prepare(
        "SELECT u.id AS student_user_id, u.display_name, sp.roll,
                COUNT(d.id) AS total,
                SUM(CASE WHEN d.status='present' THEN 1 ELSE 0 END) AS present,
                SUM(CASE WHEN d.status='absent' THEN 1 ELSE 0 END) AS absent,
                SUM(CASE WHEN d.status='late' THEN 1 ELSE 0 END) AS late,
                SUM(CASE WHEN d.status='excused' THEN 1 ELSE 0 END) AS excused
         FROM users u
         JOIN student_profiles sp ON sp.user_id=u.id
         LEFT JOIN student_daily_attendance d
           ON d.academy_id=u.academy_id AND d.student_user_id=u.id
          AND d.attendance_date>=? AND d.attendance_date<?{$slotSql}
         WHERE u.academy_id=? AND u.role='student'
           AND u.status='approved' AND sp.status='active'{$scopeSql}
         GROUP BY u.id, u.display_name, sp.roll
         ORDER BY sp.roll COLLATE NOCASE, u.display_name"
    );
    $stmt->execute($summaryParams);
    $summary = $stmt->fetchAll();

    $recentParams = [$academyId, $start, $end];
    if ($slot !== 'all') $recentParams[] = $slot;
    if ($scopeParams) array_push($recentParams, ...$scopeParams);
    $recent = $db->prepare(
        "SELECT d.student_user_id, u.display_name, sp.roll, d.attendance_date,
                d.attendance_slot, d.status, d.note, d.updated_at
         FROM student_daily_attendance d
         JOIN users u ON u.id=d.student_user_id AND u.academy_id=d.academy_id
         JOIN student_profiles sp ON sp.user_id=u.id
         WHERE d.academy_id=? AND d.attendance_date>=? AND d.attendance_date<?
           AND u.status='approved' AND sp.status='active'{$slotSql}{$scopeSql}
         ORDER BY d.attendance_date DESC, d.id DESC
         LIMIT 100"
    );
    $recent->execute($recentParams);
    return ['summary' => $summary, 'records' => $recent->fetchAll()];
}

$user = api_current_user($db);
api_require_role($user, ['principal', 'ustad', 'student']);
api_daily_attendance_ensure_schema($db);

$academyId = (int) $user['academy_id'];
$role = (string) $user['role'];

if ($method === 'GET' && $path === 'attendance/daily') {
    $date = api_daily_attendance_date((string) ($_GET['date'] ?? gmdate('Y-m-d')));
    $slot = api_daily_attendance_slot((string) ($_GET['slot'] ?? 'daily'));
    [$scopeSql, $scopeParams] = api_daily_attendance_scope($user);
    $stmt = $db->prepare(
        "SELECT d.student_user_id, d.attendance_date, d.attendance_slot,
                d.status, d.note, d.marked_by, d.updated_at
         FROM student_daily_attendance d
         JOIN users u ON u.id=d.student_user_id AND u.academy_id=d.academy_id
         JOIN student_profiles sp ON sp.user_id=u.id
         WHERE d.academy_id=? AND d.attendance_date=? AND d.attendance_slot=? AND u.status='approved' AND sp.status='active'{$scopeSql}
         ORDER BY sp.roll COLLATE NOCASE, u.display_name"
    );
    $stmt->execute(array_merge([$academyId, $date, $slot], $scopeParams));
    api_json_response(['ok' => true, 'date' => $date, 'slot' => $slot, 'items' => $stmt->fetchAll()]);
}

if ($method === 'GET' && $path === 'attendance/daily/report') {
    $month = trim((string) ($_GET['month'] ?? gmdate('Y-m')));
    $slot = strtolower(trim((string) ($_GET['slot'] ?? 'all')));
    if ($slot !== 'all') $slot = api_daily_attendance_slot($slot);
    api_json_response(['ok' => true, 'month' => $month] + api_daily_attendance_report($db, $user, $month, $slot));
}

if ($method === 'POST' && $path === 'attendance/daily/bulk') {
    api_require_role($user, ['principal', 'ustad']);
    api_require_csrf();
    $payload = api_request_json();
    $date = api_daily_attendance_date((string) ($payload['date'] ?? ''));
    $slot = api_daily_attendance_slot((string) ($payload['slot'] ?? 'daily'));
    $items = $payload['items'] ?? null;
    if (!is_array($items) || count($items) < 1 || count($items) > 500) {
        api_error('INVALID_ATTENDANCE_ITEMS', 422);
    }

    $studentCheckSql = "SELECT u.id
        FROM users u
        JOIN student_profiles sp ON sp.user_id=u.id
        WHERE u.id=? AND u.academy_id=? AND u.role='student'
          AND u.status='approved' AND sp.status='active'";
    if ($role === 'ustad') {
        $studentCheckSql .= " AND (sp.ustad_user_id=? OR EXISTS (
            SELECT 1 FROM student_assignments sa
            WHERE sa.academy_id=u.academy_id
              AND sa.student_user_id=u.id
              AND sa.ustad_user_id=?
              AND sa.ended_at IS NULL
        ))";
    }
    $studentCheck = $db->prepare($studentCheckSql);
    $upsert = $db->prepare(
        "INSERT INTO student_daily_attendance
         (academy_id,student_user_id,attendance_date,attendance_slot,status,note,marked_by,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?)
         ON CONFLICT(academy_id,student_user_id,attendance_date,attendance_slot)
         DO UPDATE SET status=excluded.status,note=excluded.note,marked_by=excluded.marked_by,updated_at=excluded.updated_at"
    );

    $normalized = [];
    $seen = [];
    foreach ($items as $item) {
        if (!is_array($item)) api_error('INVALID_ATTENDANCE_ITEM', 422);
        $studentId = filter_var($item['studentUserId'] ?? null, FILTER_VALIDATE_INT);
        $status = (string) ($item['status'] ?? '');
        $note = trim((string) ($item['note'] ?? ''));
        if (!$studentId || !in_array($status, ['present', 'absent', 'late', 'excused', 'unmarked'], true) ||
            api_text_length($note) > 500 || isset($seen[$studentId])) {
            api_error('INVALID_ATTENDANCE_ITEM', 422);
        }
        $seen[$studentId] = true;
        $params = [$studentId, $academyId];
        if ($role === 'ustad') array_push($params, (int) $user['id'], (int) $user['id']);
        $studentCheck->execute($params);
        if (!$studentCheck->fetchColumn()) api_error('STUDENT_NOT_ASSIGNED_OR_INACTIVE', 403);
        $normalized[] = [$studentId, $status, $note === '' ? null : $note];
    }

    $now = api_now();
    $delete = $db->prepare(
        'DELETE FROM student_daily_attendance WHERE academy_id=? AND student_user_id=? AND attendance_date=? AND attendance_slot=?'
    );
    $saved = 0;
    $removed = 0;
    $db->beginTransaction();
    try {
        foreach ($normalized as [$studentId, $status, $note]) {
            if ($status === 'unmarked') {
                $delete->execute([$academyId, $studentId, $date, $slot]);
                $removed += $delete->rowCount();
                continue;
            }
            $upsert->execute([$academyId, $studentId, $date, $slot, $status, $note, (int) $user['id'], $now, $now]);
            $saved++;
        }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    api_audit($db, $academyId, (int) $user['id'], 'attendance.daily.saved', 'student_daily_attendance', $date, [
        'slot' => $slot, 'saved' => $saved, 'removed' => $removed,
    ]);
    api_json_response(['ok' => true, 'date' => $date, 'slot' => $slot, 'saved' => $saved, 'removed' => $removed]);
}

api_error('ROUTE_NOT_FOUND', 404);
