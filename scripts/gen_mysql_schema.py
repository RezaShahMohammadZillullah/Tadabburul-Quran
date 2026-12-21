#!/usr/bin/env python3
"""Generate public/api/schema.mysql.sql from the SQLite DDL embedded in public/api/lib.php.

The SQLite bootstrap in lib.php stays the source of truth for the madrasa install; this script
produces the equivalent MySQL/MariaDB schema (InnoDB, utf8mb4_bin to keep SQLite's case-sensitive
comparison semantics). Re-run after changing tables in lib.php:  python3 scripts/gen_mysql_schema.py
Statements are separated by lines containing only `-- @@`.
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIB = ROOT / 'public' / 'api' / 'lib.php'
OUT = ROOT / 'public' / 'api' / 'schema.mysql.sql'
SCHEMA_VERSION = 1

src = LIB.read_text(encoding='utf8')

# ---- 1. extract CREATE TABLE blocks (balanced parentheses) -------------------------------
tables = {}
for m in re.finditer(r'CREATE TABLE IF NOT EXISTS (\w+)\s*\(', src):
    name, i, depth = m.group(1), m.end(), 1
    while depth:
        c = src[i]; depth += (c == '(') - (c == ')'); i += 1
    tables[name] = src[m.end():i - 1]

# columns added later by ALTER TABLE migrations (final-state schema = base + these)
ALTER_ADDED = {
    'student_profiles': [('date_of_birth', 'TEXT')],
    'hifz_lessons': [('subject', "TEXT NOT NULL DEFAULT 'hifz'"), ('qaida_lesson_number', 'INTEGER')],
    'hifz_recitations': [('listened_at', 'TEXT'), ('peek_count', 'INTEGER NOT NULL DEFAULT 0'),
                         ('hidden_mushaf_used', 'INTEGER NOT NULL DEFAULT 0'), ('hide_percent_used', 'INTEGER NOT NULL DEFAULT 0'),
                         ('duration_sec', 'INTEGER NOT NULL DEFAULT 0'), ('file_size_kb', 'INTEGER NOT NULL DEFAULT 0'),
                         ('audio_source_type', "TEXT NOT NULL DEFAULT 'recorded'")],
    'audio_files': [('purpose', "TEXT NOT NULL DEFAULT 'recitation'"),
                    ('session_id', 'INTEGER REFERENCES live_sessions(id) ON DELETE SET NULL')],
    'live_attendance_events': [('provider_event_id', 'TEXT UNIQUE')],
    'users': [('must_change_password', 'INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1))')],
}

# ---- 2. helpers -----------------------------------------------------------------------------
def split_top(body):
    parts, depth, cur, q = [], 0, '', None
    for ch in body:
        if q:
            cur += ch
            if ch == q: q = None
            continue
        if ch in "'\"": q = ch; cur += ch; continue
        if ch == '(': depth += 1
        if ch == ')': depth -= 1
        if ch == ',' and depth == 0:
            parts.append(cur.strip()); cur = ''
        else:
            cur += ch
    if cur.strip(): parts.append(cur.strip())
    return parts

LONG_TEXT = {'body', 'message', 'notes', 'note', 'transcript', 'student_note', 'review_note', 'reason', 'remarks',
             'verification_note', 'decision_note', 'revoke_reason', 'logo_url', 'refresh_token_encrypted', 'p256dh',
             'auth_secret', 'applicant_name'}
SIZES = {'email': 190, 'requested_email': 190, 'phone': 190, 'requested_phone': 190, 'guardian_phone': 64,
         'code': 64, 'roll': 64, 'room_slug': 190, 'room_name': 190, 'certificate_no': 100, 'endpoint': 700,
         'provider_event_id': 160, 'relative_path': 500, 'whatsapp_group_url': 500, 'password_hash': 255,
         'ip_hash': 190, 'entity_id': 190, 'related_id': 190, 'metadata_json': 4000, 'id': 64,
         'audio_id': 64, 'drive_file_id': 255, 'folder_id': 255, 'connected_email': 190, 'mime_type': 100,
         'display_name': 255, 'name': 255, 'title': 255, 'guardian_name': 255, 'specialty': 255, 'action': 190,
         'entity_type': 100, 'course_title': 255, 'designation': 190, 'timezone': 64}
SMALL = re.compile(r'(_at|_date|^status$|^role$|^level$|type$|^source$|^subject$|^purpose$|^category$|^state$)')

def mysql_text_type(col, has_default):
    if col in SIZES: return f'VARCHAR({SIZES[col]})'
    if col in LONG_TEXT and not has_default: return 'TEXT'
    if SMALL.search(col): return 'VARCHAR(64)'
    return 'VARCHAR(255)'

def convert_column(table, line):
    """Return (mysql_column_def, [fk constraints]) for one column definition line."""
    fks = []
    m = re.match(r'(\w+)\s+(INTEGER|TEXT|REAL)\b(.*)$', line, re.S)
    col, typ, rest = m.group(1), m.group(2), m.group(3)
    # inline REFERENCES -> separate FK
    ref = re.search(r'\s*REFERENCES\s+(\w+)\((\w+)\)(\s+ON DELETE (CASCADE|SET NULL|RESTRICT))?', rest)
    if ref:
        fk = f'FOREIGN KEY ({col}) REFERENCES {ref.group(1)}({ref.group(2)})'
        if ref.group(4): fk += f' ON DELETE {ref.group(4)}'
        fks.append(fk)
        rest = rest.replace(ref.group(0), '')
    pk_auto = 'PRIMARY KEY AUTOINCREMENT' in rest
    if pk_auto:
        return f'{col} INT NOT NULL AUTO_INCREMENT PRIMARY KEY', fks
    has_default = 'DEFAULT' in rest
    if typ == 'INTEGER': t = 'INT'
    elif typ == 'REAL': t = 'DOUBLE'
    else: t = mysql_text_type(col, has_default)
    if 'PRIMARY KEY' in rest and 'NOT NULL' not in rest:
        rest = rest.replace('PRIMARY KEY', 'NOT NULL PRIMARY KEY')
    return f'{col} {t}{rest}'.strip(), fks

# ---- 3. build statements ---------------------------------------------------------------------
GENERATED = {  # MySQL replacement for SQLite partial unique indexes: unique key over a generated column
    'users': [
        ("staff_phone_key VARCHAR(190) GENERATED ALWAYS AS (CASE WHEN role <> 'student' THEN phone END) VIRTUAL",
         'UNIQUE KEY idx_users_non_student_phone_unique (staff_phone_key)'),
        ("staff_email_key VARCHAR(190) GENERATED ALWAYS AS (CASE WHEN role <> 'student' THEN email END) VIRTUAL",
         'UNIQUE KEY idx_users_non_student_email_unique (staff_email_key)'),
    ],
    'live_sessions': [
        ("preset_key VARCHAR(64) GENERATED ALWAYS AS (CASE WHEN session_type IN ('fajr','maghrib') THEN session_type END) VIRTUAL",
         'UNIQUE KEY idx_live_sessions_daily_preset_unique (academy_id, session_date, preset_key)'),
    ],
    'hifz_live_attendance': [
        ("open_key TINYINT GENERATED ALWAYS AS (CASE WHEN left_at IS NULL THEN 1 END) VIRTUAL",
         'UNIQUE KEY idx_hifz_live_attendance_one_open (academy_id, ustad_user_id, student_user_id, open_key)'),
    ],
}
SKIP_INDEX = {'idx_users_non_student_phone_unique', 'idx_users_non_student_email_unique',
              'idx_live_sessions_daily_preset_unique', 'idx_hifz_live_attendance_one_open',
              'idx_live_event_provider_id'}  # last one: column already UNIQUE

index_stmts = {}
for m in re.finditer(r'CREATE (UNIQUE )?INDEX IF NOT EXISTS (\w+)\s+ON (\w+)\s*\(([^)]*)\)', src):
    uniq, name, table, cols = m.groups()
    if name in SKIP_INDEX or name in index_stmts: continue
    cols = re.sub(r'\s+', ' ', cols.strip())
    index_stmts[name] = (table, f"{'UNIQUE ' if uniq else ''}KEY {name} ({cols})")

# dependency order
deps = {t: set(re.findall(r'REFERENCES (\w+)\(', b)) - {t} for t, b in tables.items()}
for t, cols in ALTER_ADDED.items():
    for _, d in cols:
        deps[t] |= set(re.findall(r'REFERENCES (\w+)\(', d)) - {t}
order, done = [], set()
while len(order) < len(tables):
    progressed = False
    for t in tables:
        if t in done: continue
        if deps[t] <= done: order.append(t); done.add(t); progressed = True
    if not progressed: raise SystemExit('circular FK dependency: ' + str(set(tables) - done))

out = []
out.append(f'-- Generated by scripts/gen_mysql_schema.py from public/api/lib.php. Do not edit by hand.\n-- schema_version={SCHEMA_VERSION}\n-- @@')
for t in order:
    defs = split_top(tables[t])
    # add later-ALTERed columns if the base DDL does not already have them
    have = {re.match(r'(\w+)', d).group(1) for d in defs if re.match(r'(\w+)\s+(INTEGER|TEXT|REAL)', d)}
    extra = [f'{c} {d}' for c, d in ALTER_ADDED.get(t, []) if c not in have]
    cols, fks, table_level = [], [], []
    for d in defs + extra:
        if re.match(r'(\w+)\s+(INTEGER|TEXT|REAL)\b', d):
            c, f = convert_column(t, d); cols.append(c); fks += f
        else:
            table_level.append(d)   # CHECK(...), UNIQUE(...), PRIMARY KEY(...)
    # table-level UNIQUE(a,b) -> UNIQUE KEY
    tl = []
    for d in table_level:
        m = re.match(r'UNIQUE\s*\(([^)]*)\)', d)
        if m: tl.append(f'UNIQUE KEY uq_{t}_{re.sub(r"[^a-z_]", "", m.group(1).replace(",", "_"))[:40]} ({m.group(1)})')
        else: tl.append(d)
    # columns that take part in keys must not be TEXT
    keyed = set()
    for d in tl:
        for grp in re.findall(r'\(([^)]*)\)', d):
            if d.startswith(('UNIQUE', 'PRIMARY')): keyed |= {x.strip() for x in grp.split(',')}
    for n, (tb, ddl) in index_stmts.items():
        if tb == t: keyed |= {x.strip().split()[0] for x in re.search(r'\((.*)\)', ddl).group(1).split(',')}
    cols = [re.sub(r'^(\w+) TEXT\b', lambda mm: f'{mm.group(1)} VARCHAR({SIZES.get(mm.group(1), 191)})', c) if c.split()[0] in keyed and ' TEXT' in c[:len(c.split()[0]) + 6] else c for c in cols]
    gen_cols = GENERATED.get(t, [])
    body = cols + [g[0] for g in gen_cols] + tl + [g[1] for g in gen_cols]
    body += [ddl for n, (tb, ddl) in index_stmts.items() if tb == t]
    body += fks
    out.append(f'CREATE TABLE IF NOT EXISTS {t} (\n  ' + ',\n  '.join(body) +
               '\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;\n-- @@')

# triggers (SQLite RAISE(ABORT) -> MySQL SIGNAL; message text is what the PHP code matches on)
out.append('''DROP TRIGGER IF EXISTS trg_users_email_role_unique_insert;
-- @@
CREATE TRIGGER trg_users_email_role_unique_insert BEFORE INSERT ON users FOR EACH ROW
BEGIN
  IF NEW.email IS NOT NULL AND EXISTS (
      SELECT 1 FROM users existing_user
      WHERE LOWER(existing_user.email) = LOWER(NEW.email)
        AND (NEW.role <> 'student' OR existing_user.role <> 'student')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'EMAIL_ALREADY_IN_USE';
  END IF;
END;
-- @@
DROP TRIGGER IF EXISTS trg_users_email_role_unique_update;
-- @@
CREATE TRIGGER trg_users_email_role_unique_update BEFORE UPDATE ON users FOR EACH ROW
BEGIN
  IF NEW.email IS NOT NULL AND (NOT (NEW.email <=> OLD.email) OR NOT (NEW.role <=> OLD.role)) AND EXISTS (
      SELECT 1 FROM users existing_user
      WHERE existing_user.id <> NEW.id
        AND LOWER(existing_user.email) = LOWER(NEW.email)
        AND (NEW.role <> 'student' OR existing_user.role <> 'student')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'EMAIL_ALREADY_IN_USE';
  END IF;
END;
-- @@
DROP TRIGGER IF EXISTS trg_student_roll_unique_insert;
-- @@
CREATE TRIGGER trg_student_roll_unique_insert BEFORE INSERT ON student_profiles FOR EACH ROW
BEGIN
  IF NEW.roll IS NOT NULL AND EXISTS (
      SELECT 1 FROM student_profiles sp
      JOIN users existing_user ON existing_user.id = sp.user_id
      JOIN users new_user ON new_user.id = NEW.user_id
      WHERE existing_user.academy_id <=> new_user.academy_id AND sp.roll = NEW.roll) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'DUPLICATE_STUDENT_ID';
  END IF;
END;
-- @@
DROP TRIGGER IF EXISTS trg_student_roll_unique_update;
-- @@
CREATE TRIGGER trg_student_roll_unique_update BEFORE UPDATE ON student_profiles FOR EACH ROW
BEGIN
  IF NEW.roll IS NOT NULL AND NOT (NEW.roll <=> OLD.roll) AND EXISTS (
      SELECT 1 FROM student_profiles sp
      JOIN users existing_user ON existing_user.id = sp.user_id
      JOIN users new_user ON new_user.id = NEW.user_id
      WHERE existing_user.academy_id <=> new_user.academy_id
        AND sp.roll = NEW.roll AND sp.user_id <> NEW.user_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'DUPLICATE_STUDENT_ID';
  END IF;
END;
-- @@''')
OUT.write_text('\n'.join(out) + '\n', encoding='utf8')
print(f'wrote {OUT.relative_to(ROOT)}: {len(order)} tables, {len(index_stmts)} extra indexes, 4 triggers')
