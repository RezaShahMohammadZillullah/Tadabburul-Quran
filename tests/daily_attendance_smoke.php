<?php
declare(strict_types=1);

function expect(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException('FAIL: ' . $message);
}

$db = new PDO('sqlite::memory:');
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->exec('PRAGMA foreign_keys=ON');
$db->exec("CREATE TABLE academies(id INTEGER PRIMARY KEY, name TEXT NOT NULL)");
$db->exec("CREATE TABLE users(
    id INTEGER PRIMARY KEY, academy_id INTEGER NOT NULL REFERENCES academies(id),
    role TEXT NOT NULL, status TEXT NOT NULL, display_name TEXT NOT NULL
)");
$db->exec("CREATE TABLE student_profiles(
    user_id INTEGER PRIMARY KEY REFERENCES users(id), roll TEXT,
    status TEXT NOT NULL DEFAULT 'active', ustad_user_id INTEGER REFERENCES users(id)
)");
$db->exec("CREATE TABLE student_assignments(
    id INTEGER PRIMARY KEY, academy_id INTEGER NOT NULL, student_user_id INTEGER NOT NULL,
    ustad_user_id INTEGER, started_at TEXT NOT NULL, ended_at TEXT
)");

$db->exec(file_get_contents(__DIR__ . '/../public/api/migrations/003_daily_attendance.sql'));

$db->exec("INSERT INTO academies(id,name) VALUES(1,'Academy One'),(2,'Academy Two')");
$db->exec("INSERT INTO users(id,academy_id,role,status,display_name) VALUES
    (10,1,'principal','approved','Principal One'),
    (11,1,'ustad','approved','Ustad One'),
    (12,1,'student','approved','Student Assigned Directly'),
    (13,1,'student','approved','Student Assigned Historically'),
    (14,1,'ustad','approved','Other Ustad'),
    (15,1,'student','approved','Student Assigned Through History'),
    (16,1,'student','approved','Student With No Attendance'),
    (20,2,'student','approved','Other Academy Student')");
$db->exec("INSERT INTO student_profiles(user_id,roll,status,ustad_user_id) VALUES
    (12,'01','active',11),(13,'02','active',14),(15,'03','active',NULL),(16,'04','active',NULL),(20,'01','active',NULL)");
$db->exec("INSERT INTO student_assignments(id,academy_id,student_user_id,ustad_user_id,started_at,ended_at)
    VALUES(1,1,15,11,'2026-01-01T00:00:00Z',NULL)");

$insert = $db->prepare("INSERT INTO student_daily_attendance
    (academy_id,student_user_id,attendance_date,attendance_slot,status,note,marked_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(academy_id,student_user_id,attendance_date,attendance_slot)
    DO UPDATE SET status=excluded.status,note=excluded.note,marked_by=excluded.marked_by,updated_at=excluded.updated_at");
$insert->execute([1,12,'2026-12-25','daily','present',null,10,'2026-12-25T00:00:00Z','2026-12-25T00:00:00Z']);
$insert->execute([1,12,'2026-12-25','daily','late','Arrived late',10,'2026-12-25T00:00:00Z','2026-12-25T01:00:00Z']);
$insert->execute([1,13,'2026-12-25','daily','absent',null,10,'2026-12-25T00:00:00Z','2026-12-25T00:00:00Z']);
$insert->execute([1,15,'2026-12-25','daily','excused',null,11,'2026-12-25T00:00:00Z','2026-12-25T00:00:00Z']);

$count = (int)$db->query("SELECT COUNT(*) FROM student_daily_attendance")->fetchColumn();
expect($count === 3, 'upsert keeps one row per student/date/slot');

$principal = $db->query("SELECT d.student_user_id FROM student_daily_attendance d
    JOIN users u ON u.id=d.student_user_id AND u.academy_id=d.academy_id
    JOIN student_profiles sp ON sp.user_id=u.id
    WHERE d.academy_id=1 AND d.attendance_date='2026-12-25'")->fetchAll(PDO::FETCH_COLUMN);
expect(count($principal) === 3, 'principal sees all tenant students');
expect(!in_array(20, array_map('intval',$principal), true), 'principal cannot see another academy student');

$ustad = $db->prepare("SELECT d.student_user_id FROM student_daily_attendance d
    JOIN users u ON u.id=d.student_user_id AND u.academy_id=d.academy_id
    JOIN student_profiles sp ON sp.user_id=u.id
    WHERE d.academy_id=? AND (sp.ustad_user_id=? OR EXISTS (
      SELECT 1 FROM student_assignments sa WHERE sa.academy_id=u.academy_id
      AND sa.student_user_id=u.id AND sa.ustad_user_id=? AND sa.ended_at IS NULL
    )) ORDER BY d.student_user_id");
$ustad->execute([1,11,11]);
$ustadIds = array_map('intval',$ustad->fetchAll(PDO::FETCH_COLUMN));
expect($ustadIds === [12,15], 'Ustad sees directly and historically assigned active students only');

$ustadCanMark = $db->prepare("SELECT u.id FROM users u
    JOIN student_profiles sp ON sp.user_id=u.id
    WHERE u.id=? AND u.academy_id=? AND u.role='student'
      AND u.status='approved' AND sp.status='active'
      AND (sp.ustad_user_id=? OR EXISTS (
        SELECT 1 FROM student_assignments sa WHERE sa.academy_id=u.academy_id
        AND sa.student_user_id=u.id AND sa.ustad_user_id=? AND sa.ended_at IS NULL
      ))");
$ustadCanMark->execute([12,1,11,11]);
expect((int)$ustadCanMark->fetchColumn() === 12, 'Ustad may mark a directly assigned student');
$ustadCanMark->execute([15,1,11,11]);
expect((int)$ustadCanMark->fetchColumn() === 15, 'Ustad may mark a student with an active assignment-history row');
$ustadCanMark->execute([13,1,11,11]);
expect($ustadCanMark->fetchColumn() === false, 'Ustad cannot mark a student assigned to another Ustad');
$ustadCanMark->execute([13,1,14,14]);
expect((int)$ustadCanMark->fetchColumn() === 13, 'the assigned Ustad can mark their own student');

$student = $db->prepare("SELECT d.student_user_id FROM student_daily_attendance d
    JOIN users u ON u.id=d.student_user_id AND u.academy_id=d.academy_id
    JOIN student_profiles sp ON sp.user_id=u.id
    WHERE d.academy_id=? AND u.id=?");
$student->execute([1,12]);
expect(array_map('intval',$student->fetchAll(PDO::FETCH_COLUMN)) === [12], 'student sees only own attendance');

$summaryRows = $db->query("SELECT u.id AS student_user_id, COUNT(d.id) AS total,
    SUM(CASE WHEN d.status='present' THEN 1 ELSE 0 END) present,
    SUM(CASE WHEN d.status='absent' THEN 1 ELSE 0 END) absent,
    SUM(CASE WHEN d.status='late' THEN 1 ELSE 0 END) late,
    SUM(CASE WHEN d.status='excused' THEN 1 ELSE 0 END) excused
    FROM users u JOIN student_profiles sp ON sp.user_id=u.id
    LEFT JOIN student_daily_attendance d ON d.academy_id=u.academy_id AND d.student_user_id=u.id
      AND d.attendance_date>='2026-12-01' AND d.attendance_date<'2027-01-01'
    WHERE u.academy_id=1 AND u.role='student' AND u.status='approved' AND sp.status='active'
    GROUP BY u.id")->fetchAll(PDO::FETCH_ASSOC);
expect(count($summaryRows) === 4, 'monthly report includes every active student in the academy');
$zeroRow = array_values(array_filter($summaryRows, static fn(array $row): bool => (int)$row['student_user_id'] === 16))[0] ?? null;
expect($zeroRow !== null && (int)$zeroRow['total'] === 0, 'monthly report shows students with zero recorded attendance');
$summary = array_values(array_filter($summaryRows, static fn(array $row): bool => (int)$row['student_user_id'] === 12))[0] ?? [];
expect((int)($summary['late'] ?? 0) === 1, 'monthly late aggregation is correct');
$absentRow = array_values(array_filter($summaryRows, static fn(array $row): bool => (int)$row['student_user_id'] === 13))[0] ?? [];
expect((int)($absentRow['absent'] ?? 0) === 1, 'monthly absent aggregation is correct');
$excusedRow = array_values(array_filter($summaryRows, static fn(array $row): bool => (int)$row['student_user_id'] === 15))[0] ?? [];
expect((int)($excusedRow['excused'] ?? 0) === 1, 'monthly excused aggregation is correct');

$delete = $db->prepare("DELETE FROM student_daily_attendance WHERE academy_id=? AND student_user_id=? AND attendance_date=? AND attendance_slot=?");
$delete->execute([1,12,'2026-12-25','daily']);
expect((int)$db->query("SELECT COUNT(*) FROM student_daily_attendance WHERE student_user_id=12")->fetchColumn() === 0, 'unmark removes the selected record only');

echo "PASS: daily Hajira schema, tenant isolation, Principal/Ustad/Student scopes, upsert, monthly aggregation, and unmark.\n";
