# Test Report — Tadabburul Quran

Updated: 2026-12-12
Branch: `Academy`
Source merge: `f4c59c68b6a40df5a3c4ebf628af88326aa7c503`

## CI run #1 — PASS
Workflow: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/actions/runs/48968312211
Head commit: `9fbfb4626a0c532bbc7756935c6c34e6ca9aba8d`
Run conclusion: `success`

Actual output:
- `npm ci --no-audit --no-fund`: `added 482 packages in 8s`.
- `npm test`: TAP output `# tests 6`, `# pass 6`, `# fail 0`.
- `npm run lint`: `tsc --noEmit`, exit success.
- `npm run build:standard`: Vite 8.4.2; `✓ 1741 modules transformed`; `✓ built in 724ms`; PWA generated service worker with 30 precache entries.
- `npm run build:enterprise`: Vite 8.4.2; `✓ 1741 modules transformed`; `✓ built in 775ms`; PWA generated service worker with 30 precache entries.
- PHP 8.3 syntax checks: no syntax errors in `public/api/lib.php`, `public/api/drive.php`, `public/api/index.php`, `public/api/router.php`, `scripts/cleanup_academy_audio.php`.
- PHP smoke output: `PASS: PHP API auth, approvals, tenant roles, roster persistence, assignment, release, audit, and Jitsi-room smoke tests`.
- Non-fatal warning: generated JavaScript chunks exceed 500 kB minified (Standard ~1,320.61 kB; Enterprise ~1,524.95 kB). Build succeeds; code splitting should be optimized.

## CI run #2 — IN PROGRESS
Workflow commit: `edea677e72e749f4e9d1ccef8bda6c96a2af3009`
Workflow will:
- Build Standard cPanel distribution ZIP.
- Build Enterprise local distribution ZIPs.
- Check ZIP integrity and required files.
- Upload ZIPs as artifact `tadabbur-academy-distribution-packs`.
- Re-run PHP syntax and API smoke tests.

Do not mark ZIPs as passed until run #2 succeeds and artifacts are inspected.

## Not yet verified
- Native Windows MSI/EXE installers (existing Enterprise ZIP uses BAT launchers and desktop shortcuts only).
- Frontend-to-API end-to-end login and persistent CRUD.
- Browser tests for roles, approvals, room audio/video and updates.
- Real Google Drive OAuth/upload/remote verification and 48-hour cron cleanup.
- Permanent Quran/Dua/Azkar audio exclusion in a live cleanup test.
- cPanel package deployment (deployment is not authorized).

## Release gate
No production release or cPanel upload until all relevant tests pass and generated artifacts are inspected. Never call a batch-launcher ZIP a native Windows installer.
