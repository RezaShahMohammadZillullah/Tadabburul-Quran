# Production SQLite Database Preparation and Migration Runbook

Updated: 2026-12-15
Merged application commit: `95cad3f98ce8d109852e2c1f6adf1956d58b921d`

## Important boundary

This runbook prepares the production database upgrade. It does not claim that the live database has been backed up or migrated. No production hosting or database access is performed by GitHub CI.

The Academy API calls `api_db()` before serving routes. Therefore the first API request after the new PHP files are deployed runs the schema creation and additive/compatibility migrations automatically. A simple `GET /api/health` is enough to trigger that migration. Do not call it on production until the backup and deployment checks below are complete.

## Confirmed live Academy path and database

The user has confirmed that real MDOHS-2026 Students and the Principal are actively using:

`https://academy.vartexengg.com/academy-update/?academy=MDOHS-2026`

The corresponding live pilot database file exists at:

`/home/vartexengg/tadabbur-enterprise-private/academy-update/data/academy.sqlite`

Treat this as the **live production database**, despite the directory name `academy-update`. Do not treat it as disposable staging data.

The separate default path:

`/home/vartexengg/tadabbur-enterprise-private/data/academy.sqlite`

was reported by the user to be absent. Do not create an empty database there, move the active database, or change the configured data directory just to match the default path.

The private configuration is:

`/home/vartexengg/tadabbur-enterprise-private/config.php`

Before deployment, inspect the configuration in cPanel File Manager and verify that `TADABBUR_DATA_DIR` (if set) resolves to the existing live database directory above. Do not copy or share any secret values. Confirm the actual live document root in cPanel; the URL path alone is not proof of the configured filesystem document root.

No separate, unused staging database has been confirmed. If a separate staging environment is needed later, it must have its own isolated data directory and must never be pointed at this live database.

## Pre-migration checklist (cPanel File Manager)

1. Confirm the live document root and private config path. Confirm `TADABBUR_ENTERPRISE_ENABLED=1` and that `TADABBUR_DATA_DIR` (if set) points to the live private data directory.
2. Confirm the live database file exists and record its size and modified time. If it does not exist, stop: do not create a blank production DB as a substitute for the existing pilot data.
3. Schedule a short maintenance window. Prevent new app/API requests and writes for the duration of the backup and migration. Do not rely on copying an actively written SQLite database file.
4. In File Manager, create a timestamped backup folder outside `public_html`, for example `/home/<account>/tadabbur-enterprise-private/backups/pre-academy-merge-YYYYMMDD-HHMM/`.
5. Back up the confirmed live file `/home/vartexengg/tadabbur-enterprise-private/academy-update/data/academy.sqlite` and, if present, its `academy.sqlite-wal` and `academy.sqlite-shm` sidecar files together while the application is quiescent. Also preserve the existing private `config.php` and the configured private audio directory; do not overwrite or expose either.
6. Keep the backup untouched. Record its filenames, sizes and timestamps. Do not upload the backup into a public web directory.

If you cannot reliably stop writes or safely copy the SQLite database and its WAL sidecar together, stop and request an online SQLite backup procedure before proceeding.

## Deploy and migrate

1. Deploy the verified merged Academy application package to the confirmed live application document root serving `/academy-update/`, preserving the existing private config, live database, audio archive and all unrelated files. Do not change the data path or overwrite the live database.
2. Ensure the hosting PHP version has `pdo_sqlite` and `sqlite3`. XLSX roster import additionally requires `zip` and `xml`.
3. With the maintenance window still active, make the first API request:
   `https://<live-host>/<app-base>/api/health`
   This invokes `api_db()` and applies the idempotent schema setup/migrations. Expected JSON includes `ok: true`, `service: tadabbur-academy-api`, and `database: sqlite`.
4. If the response is not HTTP 200 with that JSON, stop. Do not repeatedly refresh or try to repair the database by hand. Preserve the error response and PHP error log for diagnosis.
5. Only after a successful health response, test login with an existing authorized pilot account and verify its academy code/tenant. Do not create a new Vartex Admin account or reset any password as part of migration.

## Migration scope and preservation

The merged API schema setup is designed to be additive/idempotent. It creates new tenant-scoped Hifz room attendance and certificate tables/indexes; adds recitation/audio/attendance columns where absent; adds indexes/triggers for Student shared guardian contacts while keeping staff contacts unique; and adds nullable `student_profiles.date_of_birth` for the new Student DOB feature. Existing Students keep NULL DOB until the Principal enters it. Student registration requires a valid non-future DOB; Ustad and Principal registration do not.

The compatibility migration that rebuilds the legacy `users` table is transactional and preserves user IDs, Student profile foreign keys and existing `must_change_password` values. The `live_sessions` compatibility migration is also transactional. Automated smoke tests passed on isolated test databases, including `PRAGMA foreign_key_check`.

The code does not import the six MDOHS Students, two Ustads or Principal from a staging database, and it must not replace the production database with a CI/test database.

## Post-migration acceptance

Before ending maintenance mode, verify:

- API health returns HTTP 200 and the expected service JSON.
- Existing Principal, Ustad and Student accounts can log in using their existing credentials.
- Academy code/tenant separation is correct; root demo remains separate from the MDOHS tenant.
- Existing roster, Student-Ustad assignments, attendance, recitations and Jitsi settings/data remain present.
- Principal can view the Central Attendance Register and existing records.
- No foreign-key errors or PHP migration errors are reported.
- Private audio files remain accessible to the existing app and were not overwritten.

If any existing data is missing or any migration error occurs, keep the app in maintenance mode. Do not attempt a second migration or restore over the live DB until the cause and backup consistency are established.

## Rollback

Rollback means restoring the pre-migration database backup and the matching previous application files as a coordinated pair. Do not restore only `academy.sqlite` while leaving a post-migration code version active. If writes occurred after migration, preserve the current database separately before any rollback; restoring the old backup will discard those later writes.

## Explicitly not completed by this runbook

- No production DB backup has been taken.
- No production DB migration has been executed.
- No cPanel deployment has been performed.
- No private config, password, token, audio file or database content has been accessed by the assistant.
- First-party Live Audio media server is still a separate infrastructure task; Jitsi remains independent.
