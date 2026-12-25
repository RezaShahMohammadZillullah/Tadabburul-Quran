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
