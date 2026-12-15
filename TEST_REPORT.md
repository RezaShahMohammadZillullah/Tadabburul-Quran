# Test Report — Tadabburul Quran

Updated: 2026-12-14
Branch: `fix/principal-demo-parity-and-roster-csv` (PR #17; base `Academy`)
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


## 2026-12-14 — Academy CI and staging package verification

- Academy CI run: `49293418525` — SUCCESS on `c8a00fbb77507d810c0e1841a6f3dd8ef0254003`.
- Academy development verification run: `49293418557` — SUCCESS on the same commit.
- Passed steps: dependency installation; voice parser regression tests; TypeScript check; Standard and Enterprise production builds; PHP syntax checks; PHP API smoke tests; Academy staging cPanel ZIP build and integrity check; upload of staging artifact.
- Verification workflow additionally passed: Standard/Enterprise/MDOHS distribution ZIP builds and edition separation; staging PWA/API path checks; API authorization/persistence smoke tests; 48-hour audio retention and permanent-audio safety tests.
- PHP smoke result: `PASS: PHP API auth, approvals, contact-change requests, Guardian identity, Student/Ustad contact activation, tenant roles, roster persistence, assignment, Hifz lessons, recitation submissions/reviews, release, audit, and Jitsi-room smoke tests`.
- PHP syntax checks passed for `public/api/diagnose-index.php`, `public/api/lib.php`, `public/api/drive.php`, `public/api/router.php`, `public/api/index.php`, `scripts/cleanup_academy_audio.php` and `scripts/generate_live_classes.php`.
- Staging artifact: `academy-enterprise-cpanel-staging`, artifact ID `16754725328`, expires 2026-12-28.
- Inner ZIP: `academy-update-staging-cpanel-latest.zip`; SHA-256 `a260d8e5ab6bd88873cf61b0fd0c81bd11f532b8997dffbe2706d2a48dedd3d8`; ZIP integrity test passed; built JS verified to contain live Hifz workspace, tenant branding route and empty-assignment message.
- Build emits non-fatal large JavaScript chunk-size warnings and GitHub runner Node.js 20 deprecation warnings. Builds and tests pass.

## Not yet verified on real hosting
- cPanel staging upload/deployment and browser-based end-to-end testing.
- Real Google Drive OAuth and remote archive verification; 48-hour cleanup on the actual host.
- Actual MDOHS roster and user assignment confirmation.
- Invisible Jitsi observer (deferred by design).


## 2026-12-14 — PR #17 Demo parity and live-room verification

- Tested head: `d77a4f5bbb0ac7e577725673d5322714f2c06da8`.
- Academy CI run `49333119391`: SUCCESS.
- Academy development verification run `49333119396`: SUCCESS.
- Passed: voice command regression tests; TypeScript check; Standard production build; Enterprise production build; Standard/Enterprise/MDOHS distribution ZIP builds; ZIP integrity and edition separation; staging PWA/API path verification; PHP syntax checks; PHP API authorization/persistence smoke tests; 180-second Hifz live-room heartbeat expiry; 48-hour audio retention and permanent-audio safety tests.
- New Hifz live-room smoke coverage: Ustad starts/stops only own room; Principal sees active rooms in same Academy; Student sees only assigned Primary Ustad room; Student cannot control room; stale heartbeat expires.
- Principal roster CSV export and instruction-delivery handling are compile/build verified; browser download and multi-account visual acceptance remain to be run on staging.
- Staging artifact: `academy-enterprise-cpanel-staging`, ID `16779381641`, created 2026-12-14, expires 2026-12-28.
- Verified distribution artifact: `tadabbur-academy-distribution-packs`, ID `16778832062`, created 2026-12-14, expires 2026-12-28.
- No cPanel deployment or live database modification was performed.

## Still requiring real-browser/hosting acceptance

- Principal, Ustad and Student visual parity against Demo Madrasa in staging.
- CSV download opened in Excel/LibreOffice and verified for Bangla UTF-8.
- Jitsi room audio join/leave and visible Principal muted observation with real test accounts.
- Hifz modal mute-all/per-student controls are still Demo-style local UI state; real Jitsi participant moderation is not verified or claimed.
- Live status semantics: verified API tests prove Ustad-controlled start/stop and portal-heartbeat expiry, not Jitsi participant presence. Closing only the external Jitsi tab while leaving the Academy portal open is not detected.
- Real Google Drive OAuth/remote archive and 48-hour cleanup on the actual hosting account.


## Independently inspected staging ZIP

- Downloaded CI artifact `16779381641` and extracted inner file `academy-update-staging-cpanel.zip`.
- Copied and verified as `academy-update-staging-cpanel-pr17.zip`.
- SHA-256: `26962879ec0c8c0cdd28f91d4417b81569c6df2b7ede4a07d0561d34c9b83094`.
- ZIP integrity test: PASS; 1,185 entries; 19,025,073 bytes.
- Confirmed root paths, `/academy-update/` asset/API base paths, `hifz_live_rooms` schema and routes, and Vartex icon.
- Confirmed no `academy.sqlite`, `config.php`, private directory or audio-storage directory is included.
- The ZIP is a staging package only. Existing private config/database/storage must be preserved if the owner deploys it manually.


## Final documentation-head verification

- PR head: `e705863a5906b562b02c132d34ec156bd642b190` (documentation-only commits after the verified application-code head).
- Academy CI run `49334442863`: SUCCESS.
- Academy development verification run `49334443043`: SUCCESS.
- Final staging artifact ID: `16779382540`, name `academy-enterprise-cpanel-staging`, expires 2026-12-28.
- Final inner package: `academy-update-staging-cpanel-pr17-final.zip`; SHA-256 `bdd90f5051d0d39b5889ccf33ad29cbea8353126c1a34c2da9153bd9d5532e59`.
- Final ZIP independently verified: 1,185 entries; 19,025,072 bytes; ZIP test PASS; base path `/academy-update/`; Hifz live-room API present; no private DB/config/audio storage included.

## 2026-12-15 — Completed Ustad audio listening status (verification pending)
- Added `hifz_recitations.listened_at` using an idempotent `PRAGMA table_info` check and `ALTER TABLE`; existing records are preserved.
- Added `POST /api/hifz/recitations/{id}/listened`, restricted to the assigned Ustad in the same Academy; repeat requests are idempotent and audited once.
- Frontend records completion only on the audio `ended` event and only when cumulative played ranges cover at least 90% of the media duration.
- Ustad queue labels pending submissions as `শোনার বাকি` or `শোনা হয়েছে · মূল্যায়ন বাকি`; review outcomes remain unchanged.
- PHP smoke test now checks Student denial, assigned Ustad success, timestamp persistence and idempotency.
- No GitHub Actions run was available for the new head at the time of this report. PHP syntax, TypeScript build, smoke test execution and real staging playback remain NOT VERIFIED. No cPanel changes or deployment performed.


## 2026-12-15 — Student Credentials Management (PR #17)
- Implemented Principal-only-own-Academy and Vartex Admin cross-Academy Student Credentials APIs.
- Implemented a credentials table and CSV export with formula-injection protection; password hashes are excluded from query fields.
- Implemented audited per-Student temporary-password reset and forced change on next login.
- Added additive SQLite migration for `users.must_change_password`.
- API smoke tests added for directory authorization, Principal and Vartex Admin reset, temporary login, blocked normal API access before password change, and restored access after password change.
- Results are pending GitHub Actions; do not mark tests passed until workflows finish.


## 2026-12-15 — Student Credentials Management verification (PASS)
- Academy CI run: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/actions/runs/49363973725 — SUCCESS on commit `42e283f27f90d4ff4b2f465cc4b9d72640dff88c`.
- Academy development verification run: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/actions/runs/49363973804 — SUCCESS on the same commit.
- Passed: voice parser tests; TypeScript check; Standard and Enterprise builds; PHP syntax; PHP API smoke tests including Principal and Vartex Admin credentials access, one-time temporary password login, blocked normal API access before password change, and restored access after changing password.
- Passed: staging PWA/API path checks, generated ZIP integrity/edition separation, and 48-hour audio retention/permanent-audio safety tests.
- Staging artifact ID: `16797555037`, name `academy-enterprise-cpanel-staging`, expires 2026-12-28.
- Wrapper ZIP SHA-256: `8a2d77371172de192f8a56ae98e29d3c987dd87e07f029b02bca53c8d618e10c`.
- Inner cPanel ZIP: `academy-update-staging-cpanel.zip`; size 19,028,860 bytes; SHA-256 `2ffa678772147111db2c76bf7bdb612ee516a6af2bfaff4e2a76b5deee18911e`; 1,185 entries; ZIP integrity test passed.
- Confirmed package contains `api/index.php`, `api/lib.php`, the new credential endpoints/migration and updated frontend bundle.
- No merge, cPanel upload, production deployment or live database change was performed.


## 2026-12-15 — On-demand Live Class coverage
- Added API/UI support for Principal and Ustad to start additional live audio sessions immediately, independent of Fajr/Maghrib preset times.
- Added API smoke cases for Principal creation, Ustad creation/self-assignment, Student create denial, Student attendance check-in, and Ustad verification.
- Existing live audio/Jitsi provider connectivity and real student/teacher class-time interaction are not fully validated in CI; user will test during a real class.
- Migration and full smoke/build verification pending next CI run.


## 2026-12-15 — On-demand Live Class verification (PASS)
- Academy CI: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/actions/runs/49365784717 — SUCCESS.
- Academy development verification: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/actions/runs/49365784656 — SUCCESS.
- Passed TypeScript, Standard/Enterprise builds, PHP syntax, PHP API smoke tests (including Principal and Ustad on-demand start, immediate live status, Ustad self-assignment, Student creation denial, Student check-in and Ustad attendance verification), staging ZIP integrity, and 48-hour audio safety checks.
- Independently simulated the old SQLite schema migration: existing Fajr session ID, attendance row and audio reference remained intact; `PRAGMA foreign_key_check` returned no errors; multiple `adhoc` sessions on the same date were accepted.
- Staging artifact ID: `16796636812`; inner package `academy-update-staging-cpanel.zip`; 1,185 entries; ZIP integrity passed.
- Inner package SHA-256: `2bd1e63011ea519ef2d0e6a06de5838744122dc49bfb54c7b5ee034210531c83`.
- Live class audio/provider connection and actual student join during a real class remain unverified by CI; user will test during class.
- PR #17 remains open and unmerged; no cPanel upload or production deployment was performed.


## 2026-12-15 — Authenticated Hifz room presence and Attendance Register (PR #18)

- Test commit: `9da8d8d48eb923b9c4d69760e67a7e93b4f780f0`.
- Academy CI run `49505789156` — SUCCESS.
- Academy Development Verification run `49505789180` — SUCCESS.
- Passed: voice parser tests; TypeScript check; Standard and Enterprise production builds; PHP 8.3 syntax checks; PHP API smoke tests; Academy staging cPanel ZIP build and integrity check; artifact upload.
- PHP API smoke coverage includes authenticated Hifz room join/heartbeat/leave, assigned-Ustad access restriction, Student identity in the central Attendance Register, and Ustad verification.
- Development verification additionally passed Standard/Enterprise/MDOHS ZIP generation, edition separation, staging PWA/API path checks, API authorization/persistence tests and 48-hour audio cleanup safety tests.
- Follow-up commit `33c748049885ebce8b77cc00d34aa208f9439d4d` stabilizes the room-presence callback across parent refreshes; its CI runs are in progress and must pass before this follow-up is fully verified.
- PR #18 remains Draft/Open. No merge, cPanel upload, production deployment or live database modification.


## 2026-12-15 — Shared Student contact and migration regression suite

- Commit: `939cd35b57c2671288b93aa59b28de446013c7e1`.
- Academy CI run `49507287375` — SUCCESS.
- Development Verification run `49507287565` — SUCCESS.
- Passed: voice parser tests; TypeScript check; Standard/Enterprise production builds; PHP syntax checks; PHP API smoke tests; legacy SQLite user-contact migration smoke test; Academy staging cPanel ZIP integrity; API authorization/persistence; 48-hour audio retention and permanent-audio safety.
- Migration test confirms legacy Student ID/profile FK and `must_change_password=1` survive; duplicate Student email is allowed; Student/staff email collision is rejected.
- API tests confirm duplicate Student email/mobile registration and Principal-approved shared Student email changes.
- PR #18 remains Draft/Open. No merge, cPanel upload, production deployment or live database modification.


## 2026-12-15 — Final roster import verification

- Commit `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce`.
- Academy CI run `49509855103` — SUCCESS.
- Development Verification run `49509855060` — SUCCESS.
- Passed: TypeScript check, Standard/Enterprise production builds, PHP syntax checks, PHP API smoke suite, CSV Student import, XLSX Ustad import, row-level partial errors, generated Student/Ustad IDs, pending approval, login blocked before approval, login enabled after approval, forced password-change flag, Ustad directory ID, legacy shared-contact migration, ZIP integrity, and audio-retention safety.
- Import contract: 100 rows/batch, 5 MB, first XLSX worksheet only; cPanel XLSX requires `zip` and `xml` PHP extensions. Full operator instructions in `ROSTER_IMPORT_GUIDE.md`.
- No merge/deployment. PR #18 remains Draft/Open.


## 2026-12-15 — Hifz Live Room attendance verification correction

- Hifz Live Room attendance integration is implemented; earlier notes describing it as not implemented are superseded.
- Existing API tests passed: Student join/heartbeat/leave, rejection of another Ustad's room, authenticated `student_user_id`/server-resolved name, Central Attendance Register visibility, and assigned Ustad verification.
- Additive `hifz_live_attendance` schema has tenant/Student/Ustad foreign keys and a partial unique index for one open presence per room/Student.
- Added a new stale Student-presence test (90-second timeout) and fixed production Student-view fallback to show no live room until the server reports one; commit `606d05483538f923e5ee12b177bb663fa66b446e` is awaiting CI.
- Room presence is not evidence of audible participation; actual self-hosted media transport remains unimplemented.


## 2026-12-15 — Final verification after attendance query correction

- Commit `f589baba0ad7d9b431853e48920d87c823b68849`.
- Academy CI run `49511218659` — SUCCESS.
- Development Verification run `49511218567` — SUCCESS.
- Passed: TypeScript, Standard/Enterprise builds, PHP syntax, PHP API authorization/persistence smoke tests, Hifz Student authenticated presence lifecycle, stale-presence auto-close, wrong-Ustad join rejection, Principal/Ustad verification, Central Register identity, session-specific attendance filtering, Jitsi trusted webhook 20-minute attendance, shared Student contacts and legacy migration, CSV/XLSX roster import and forced password change, ZIP integrity, audio-retention safety.
- Session-specific attendance now excludes Hifz rows; unfiltered Central Register continues to show Hifz room presence. No Jitsi implementation was changed.


## 2026-12-15 — Final certificate and navigation verification

- Commit `726ad70d86f877d86820353de9ff1ebb141c84f9`.
- Academy CI `49513958668` — SUCCESS.
- Development Verification `49513958712` — SUCCESS.
- Passed: TypeScript, Standard/Enterprise builds, PHP syntax, PHP API smoke suite, certificate issue for all three types, unique certificate numbers, Student self-only visibility, assigned-Ustad read-only visibility, Student/Ustad issue denial, Principal revocation, authenticated Hifz attendance, shared contacts, CSV/XLSX import, forced-password-change lifecycle, session-specific attendance filtering, ZIP integrity and audio-retention safety.
- Navigation code: Main App Settings opens tenant User Panel via Academy Code; Portal “মূল অ্যাপ” returns and clears the query parameter. Navigation and certificate operator guides added.
- Actual self-hosted WebRTC media/signaling is still not implemented. No merge or deployment.


## 2026-12-15 — Audio server deployment boundary

- Added `LIVE_AUDIO_SELF_HOSTED_PLAN.md` with a self-hosted LiveKit SFU proposal, secure token/role model, attendance webhook reconciliation and deployment checklist.
- LiveKit self-hosting requires public DNS/TLS, a VM/VPS, direct WebRTC UDP media ports and TCP fallback; do not attempt to host the SFU in the current cPanel shared-hosting document root.
- No server provisioned and no media adapter/token endpoint added pending owner approval of a separate VM/VPS and the proposed LiveKit architecture.
