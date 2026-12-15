# AI Handover — Tadabburul Quran

Updated: 2026-12-12

## Repository and branch rules
- Repository: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran
- Active development branch: `Academy`
- Production branch: `main` (do not modify)
- No cPanel deployment is authorized.
- Continue from the existing React/TypeScript application; do not recreate it.

## Source baseline
Complete editable source integrated into `Academy` from `chatgpt/academy-enterprise-dev` through PR #1:
https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/pull/1

Merge commit: `f4c59c68b6a40df5a3c4ebf628af88326aa7c503`

Includes React/TypeScript app, voice parser and tests, Hifz Academy demo/data, PHP/SQLite API, Google Drive helper, cleanup script, and Standard/Enterprise Vite build modes.

## Verification now completed
GitHub Actions run #1 passed:
https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/actions/runs/48968312211

Actual results:
- `npm ci --no-audit --no-fund`: PASS, 482 packages installed.
- `npm test`: PASS, 6 test groups, 6 passed, 0 failed.
- `npm run lint`: PASS.
- `npm run build:standard`: PASS, Vite 8.4.2; 1,741 modules transformed.
- `npm run build:enterprise`: PASS, Vite 8.4.2; 1,741 modules transformed.
- PHP 8.3 syntax checks for lib.php, drive.php, index.php, router.php and cleanup script: PASS.
- PHP API smoke tests: PASS, including registration/approval, tenant role access, student assignment/release, audit log and Jitsi room checks.
- Builds report a non-fatal >500 kB JavaScript chunk warning; optimize code splitting later.

A second workflow run #2 is currently queued to generate and verify the Standard cPanel ZIP and Enterprise local ZIP packs, and upload them as a GitHub Actions artifact. Do not treat those packs as passed until that run completes.

## Product definition
- Standard edition: existing free Tadabburul Quran, no Academy/Madrasa module.
- Enterprise edition: Standard features plus separately licensed Madrasa/Hifz Academy system.
- Initial demonstration institution: MDOHS Madrasa.
- Isolate Standard and Enterprise data.

## 2026-12-14 — Full Hifz role workspace restoration and tenant controls

- PR #12 merged into `Academy`: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/pull/12
- Merge commit: `e8577bc51d5043dc8f0bacecbace48ef35870997`.
- Follow-up Student empty-assignment message committed directly to `Academy`: `c8a00fbb77507d810c0e1841a6f3dd8ef0254003`.
- Restored `HifzStudentView`, `HifzUstadView` and `HifzPrincipalView` in the live tenant portal using tenant-scoped API data. Live views explicitly disable Demo fixture fallback. Demo root and its original 35 students remain untouched.
- Student practice now carries actual audio Blob upload, validates submitted range/type against the active assigned lesson, and persists Peek Count, hidden-Mushaf usage, masking percentage, duration, file size and audio source.
- All three Hifz lesson categories (New Sabaq, Sabqi, Amukhta) are mapped from active API lessons. Review score is converted between the Demo 10-point scale and API percentage scale. Passed review advances Sabaq.
- Student approval now requires an approved/active Primary Ustad; initial assignment history is created at approval. Null/inactive Ustad assignment is rejected, and Student login/API access is blocked when the assigned Ustad is unavailable. Reassignment history remains preserved.
- Principal can configure tenant name, HTTPS logo URL and accent colour. Vartex identity/logo and “Powered by Vartex Engineering” footer are present. The live Principal dashboard hides the ordinary Jitsi observer grid; genuinely invisible observer remains deferred.
- Existing approvals, contact-change workflow, Fajr/Maghrib schedule, attendance and Google Drive storage controls are retained.

## Release package
- Latest Academy CI run: `49293418525` — PASS.
- Latest Academy verification run: `49293418557` — PASS.
- Staging artifact ID: `16754725328`, name `academy-enterprise-cpanel-staging`, expires 2026-12-28.
- Inner cPanel package: `academy-update-staging-cpanel-latest.zip`.
- SHA-256: `a260d8e5ab6bd88873cf61b0fd0c81bd11f532b8997dffbe2706d2a48dedd3d8`.
- Package is for `https://academy.vartexengg.com/academy-update/` only. No cPanel upload or deployment has been performed.

## Remaining release gates
1. Owner manually uploads the package into the existing staging folder only, following `ACADEMY-STAGING-CPANEL-SETUP.md`; keep the live application and private live database untouched.
2. Verify staging health endpoint and isolated private database/audio paths.
3. Run browser tests with test accounts for Student/Ustad/Principal: assignment, masking, 4-second peek, audio submission, review, Pass/Retry, notifications, lesson progression and tenant separation.
4. Verify Jitsi class sessions and attendance on staging.
5. Verify real Google Drive OAuth/remote archive and 48-hour cleanup on the actual hosting account.
6. Confirm MDOHS roster and assignments from owner-approved records; do not invent names, phone numbers or data.
7. Native Windows MSI/EXE installers remain out of scope/unverified; current packages are web/PWA/cPanel distributions.

## Safety and release gates
- Do not deploy to cPanel or modify `main`.
- Do not claim Windows installer completion based on a ZIP containing batch launchers.
- Do not distribute a package until its contents and behavior have been inspected.
- Do not claim the frontend is securely connected to the API until end-to-end tests pass.

## Next AI instructions (updated 2026-12-15)
Continue on `fix/academy-pilot-followup-features` (PR #18 Draft/Open, base `Academy`). PR #17 remains separate and open; do not merge either PR or deploy without the owner's explicit direction. Read AI_HANDOVER.md, TASK_STATUS.md, CHANGELOG.md and TEST_REPORT.md first. Keep Demo Madrasa as the exact UI/Feature Baseline. Inspect existing code before editing. Commit focused changes, preserve demo data and functionality, and update the project documents with actual test results. Do not claim first-party audio transmission: the WebRTC media server is not implemented.


## 2026-12-14 — Current handover: PR #17 Demo baseline parity

- Active branch: `fix/principal-demo-parity-and-roster-csv`; PR #17 open against `Academy`.
- Latest PR head: `e705863a5906b562b02c132d34ec156bd642b190` (docs-only commits after application-code head `d77a4f5bbb0ac7e577725673d5322714f2c06da8`).
- Never redesign the Hifz views. `HifzStudentView`, `HifzUstadView`, and `HifzPrincipalView` remain the Demo baseline components. Live-only restrictions must be role/security driven and explicitly documented.
- Principal panel is enabled. Its live status comes from `GET /hifz/live-rooms`, not the separate Fajr/Maghrib seven-day `live_sessions` schedule. The schedule alone is collapsed; Attendance Register and Academy Live Class Settings stay visible.
- New table `hifz_live_rooms` is created with `CREATE TABLE IF NOT EXISTS` in API schema setup. Existing academy.sqlite is not replaced. GET is scoped by role: Principal sees active Ustads in own Academy; Ustad sees own room; Student sees only assigned Primary Ustad room. Ustad POST start/stop and heartbeat are self-only; stale room status expires after 180 seconds.
- Hifz batch room URL remains the Demo-compatible per-Academy/per-Ustad room. Principal joins muted by default and is visible to participants; do not describe this as invisible observer. Invisible observer is deferred.
- Principal Student instruction cascade deliberately matches Demo: selected Student plus their Primary Ustad, not an Academy-wide broadcast. Ustad instructions keep the Demo cascade. The inspected-submission action in live Academy sends a Ustad-only review request because role switching/impersonation is not allowed.
- Principal roster CSV includes Roll, Student Name, Level, Primary Ustad and Account Status; UTF-8 BOM and CRLF.
- Actual storage summary is from `/storage/summary`; do not show an estimated MB value in live Academy if the API is unavailable.
- Ustad Student identity/contact/roll/assignment fields are read-only in live Academy; Ustad can still update lesson range. Account creation/approval stays with Principal.
- Known limitation: Hifz modal's mute-all/per-student mic controls remain local Demo-style state; they are not wired to actual Jitsi participant mute commands. Do not claim Jitsi moderation parity until separately implemented and tested.
- Live status is a Ustad-controlled state plus Academy portal heartbeat, not a Jitsi webhook/participant-presence signal. Do not describe it as confirmed participant presence. If the portal remains open after the Jitsi tab closes, the status may remain live until manually stopped.
- CI: Academy CI run `49334442863` and Academy development verification run `49334443043` both passed on the latest PR head. Final staging artifact `16779382540`; final inner ZIP SHA-256 `bdd90f5051d0d39b5889ccf33ad29cbea8353126c1a34c2da9153bd9d5532e59`.
- No merge, cPanel upload or deployment has been performed. Owner must manually deploy the staging package and run browser acceptance tests before release.

## 2026-12-15 — Ustad listened-status implementation
- Continue on `fix/principal-demo-parity-and-roster-csv`; PR #17 remains open against `Academy` and must not be merged without explicit approval.
- New Hifz recitation field: `listened_at` (nullable timestamp). `public/api/lib.php` adds it idempotently without replacing `academy.sqlite`.
- Ustad-only endpoint: `POST /api/hifz/recitations/{id}/listened`; checks same Academy and assigned Primary Ustad, only accepts still-submitted recitations, and is idempotent.
- `HifzUstadView` calls it after natural audio end only if cumulative played ranges cover at least 90% of duration; partial playback or seeking to the end is not enough.
- Ustad list shows `শোনা হয়েছে · মূল্যায়ন বাকি`; pending listen count excludes already-listened submissions. Review outcomes remain `reviewed` / `needs_revision`.
- Smoke tests were extended. CI was not triggered/available for the latest commits; do not claim tests passed. Next: verify CI/PHP syntax/TypeScript/API smoke, then user manually updates staging and confirms real audio end-to-end. Never deploy or merge without explicit approval.


## 2026-12-15 — Central Student Credentials Management
- PR #17 branch now includes `src/components/hifz/StudentCredentialsManager.tsx`, imported by `MdoHsAcademyPortal.tsx`.
- Vartex Admin sees a cross-Academy Student credentials list; Principal sees only their own Academy.
- CSV contains Academy, Student ID/Roll, Student Name, login email/mobile, statuses, level and last login. Passwords and hashes are deliberately excluded.
- Authorized staff can individually reset a Student password. API returns a random 12-character temporary password once; audit logs only the actor, Student, Academy and reset policy, never the plaintext.
- Student must use temporary password then change it before normal API access. Admin min length 8; other roles min length 6.
- Existing passwords are not altered until an authorized reset. No bulk reset/export of temporary passwords.
- Academy CI run `49363973725` and development verification run `49363973804` both PASS on `42e283f27f90d4ff4b2f465cc4b9d72640dff88c`. TypeScript/builds, PHP syntax, new credential/reset smoke tests, staging ZIP checks and 48-hour audio safety tests passed.
- Staging artifact ID `16797555037`; inner ZIP SHA-256 `2ffa678772147111db2c76bf7bdb612ee516a6af2bfaff4e2a76b5deee18911e`. Browser acceptance on staging remains. No PR merge or cPanel deployment authorized.


## 2026-12-15 — On-demand Live Audio Class
- Principal and Ustad can create additional `adhoc` sessions at any time; existing prayer-based Fajr/Maghrib sessions remain intact.
- Principal may optionally assign an approved active Ustad; Ustad-created session is assigned to that Ustad.
- Session starts immediately, supports title + 15–180 minute duration, is listed to Students, and reuses existing attendance and 48-hour class-recording features.
- Migration preserves existing session IDs, attendance, and audio references; multiple extra sessions per day allowed.
- Academy CI `49365784717` and development verification `49365784656` PASS. TypeScript/builds, PHP syntax/API smoke, staging ZIP integrity, 48-hour audio safety, and Principal/Ustad on-demand session creation/attendance tests passed. Old-schema migration was independently simulated with existing attendance/audio foreign keys preserved.
- Staging artifact ID `16796636812`; inner ZIP SHA-256 `2bd1e63011ea519ef2d0e6a06de5838744122dc49bfb54c7b5ee034210531c83`. Actual Jitsi/audio provider connection and student participation still need the user's real-class test. PR #17 remains open/unmerged; no deployment.


## 2026-12-15 — PR #18 authenticated Hifz room presence

- Active branch: `fix/academy-pilot-followup-features`; PR #18 is Draft/Open against `Academy`, not merged or deployed.
- New additive table: `hifz_live_attendance`; it does not rebuild or modify legacy `live_attendance`, Jitsi attendance or existing user/student rows.
- Student room presence endpoints: `POST /hifz/live-rooms/{ustadId}/presence/join`, `heartbeat`, and `leave`. Identity and Academy are taken from the authenticated server session; no client-provided Student name/user ID is trusted.
- Join is allowed only for the Student's assigned Primary Ustad while that Ustad's Hifz room is live and heartbeat is fresh. Duplicate active joins are idempotent; stale presence is closed; stopping the Ustad room closes open presence records.
- `GET /live/attendance` now combines existing live-session records with Hifz room presence. Student sees own records; Ustad sees own/assigned records; Principal sees their Academy. `PATCH /hifz/live-attendance/{id}` allows Principal or the responsible Ustad to verify/reject.
- Attendance Register labels this as “Hifz Live Room · room presence” and discloses that audio transport is not yet connected. It must not be described as actual audio participation or auto-verified attendance.
- Jitsi remains separate and unchanged.
- PHP smoke tests cover authenticated join/heartbeat/leave, assigned-Ustad restriction, central register identity, and Ustad verification.
- Commit `9da8d8d48eb923b9c4d69760e67a7e93b4f780f0`: Academy CI run `49505789156` PASS; Development Verification run `49505789180` PASS.
- Follow-up commit `33c748049885ebce8b77cc00d34aa208f9439d4d` keeps the presence callback stable across parent refreshes; Academy CI run `49505970579` PASS. Development Verification and documentation-triggered runs must be checked for their final conclusion before release.
- No cPanel upload, deployment, merge, production database change or live audio server deployment has been performed.


## 2026-12-15 — Shared Student contacts and migration verification

- Student accounts may share guardian email/mobile. Student authentication remains uniquely identified by Student ID + contact.
- Staff email/mobile uniqueness remains enforced. Email collisions between Student and staff accounts are rejected.
- Legacy SQLite migration removes the global Student email uniqueness constraint and preserves existing IDs, Student profile foreign keys and `must_change_password` flags.
- Dedicated migration smoke test plus API tests cover duplicate Student email/mobile registration and Principal-approved shared email contact changes.
- Commit `939cd35b57c2671288b93aa59b28de446013c7e1`: Academy CI run `49507287375` PASS; Development Verification run `49507287565` PASS.
- Bulk CSV/Excel roster import is still not implemented. Current Student Credentials screen supports CSV export and one-time password reset only.
- PR #18 remains Draft/Open; no merge, cPanel deployment or production database change.


## 2026-12-15 — Current implementation status update

- Bulk Student/Ustad roster import is now implemented and verified; do not treat the earlier note saying it was pending as current status.
- Supported files: UTF-8 CSV and `.xlsx` (first worksheet); 100 data rows per batch; 5 MB maximum. XLSX requires PHP `zip` and `xml` extensions on cPanel.
- Student IDs are supplied or generated as `ACADEMYCODE-S-######`; Ustad IDs are stable `U-######` values derived from user IDs and exposed in the Ustad directory.
- Imports create pending accounts only. Principal approval remains mandatory; Students must be assigned an active Ustad. Temporary passwords are returned once, never stored in plaintext, and `must_change_password=1` enforces first-login change.
- Shared Student guardian email/mobile contacts are allowed; Student login remains Student ID + contact. Staff uniqueness and cross-role email collision protection remain enforced.
- Final tests on commit `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce`: Academy CI `49509855103` PASS; Development Verification `49509855060` PASS.
- Still not implemented: authenticated Hifz Live Room join/leave attendance in the central register; actual self-hosted WebRTC SFU/signaling/media transport; certificate issuance; Main App ↔ User Panel navigation.
- PR #18 is Draft/Open and has not been merged or deployed. Do not upload to cPanel or modify production DB without explicit approval.


## 2026-12-15 — Attendance implementation audit correction

- Correction to the earlier handover note: Hifz Live Room attendance is already implemented. Do **not** create a second attendance system.
- API: `POST /hifz/live-rooms/{ustadId}/presence/{join|heartbeat|leave}`; identity comes from `api_current_user()` and the active Student profile. The server validates academy, assigned Ustad, and fresh live-room heartbeat.
- Storage: additive `hifz_live_attendance` table with tenant/user foreign keys and a partial unique index allowing one open row per room/Student.
- Central register: `GET /live/attendance` merges Hifz room-presence rows (`record_type=hifz_live`), closes stale Student heartbeats after 90 seconds, and scopes Student/Ustad/Principal access. `PATCH /hifz/live-attendance/{id}` allows Principal or the assigned Ustad to verify/reject.
- UI: `HifzStudentView` joins when the Student opens the live room, heartbeats every 30 seconds, and leaves on close/unmount. Central register labels it “Hifz Live Room · room presence” and explicitly says audio transport is not connected.
- Existing API tests passed on commit `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce`. Commit `606d05483538f923e5ee12b177bb663fa66b446e` adds stale Student-presence closure test and removes the production fallback that could show a demo-live room before server status loads; check its CI before claiming the latest changes are verified.
- Actual self-hosted WebRTC SFU/signaling/media transport remains outstanding. Jitsi remains separate and unchanged.


## 2026-12-15 — Final attendance and roster verification

- Correction/final state: Hifz Live Room attendance is implemented and verified. Student identity is server-derived; join/heartbeat/leave, assigned-Ustad restriction, stale closure, central register display and Principal/Ustad verification all pass.
- Session-specific attendance query now excludes Hifz room presence; the unfiltered Central Register includes it. Tests identify rows by record type/source so overlapping table-local IDs cannot cross-match.
- Production Student view no longer assumes a room is live while server status is still loading.
- Bulk CSV/XLSX import is implemented and verified, including generated IDs, one-time temporary passwords, pending approval and forced password change.
- Final commit `f589baba0ad7d9b431853e48920d87c823b68849`: Academy CI `49511218659` PASS; Development Verification `49511218567` PASS.
- Remaining: actual self-hosted WebRTC media/signaling service, certificate issuance, Main App ↔ User Panel navigation. Jitsi remains separate and unchanged.
- PR #18 remains Draft/Open; no merge, cPanel upload or production DB change.


## 2026-12-15 — Certificate and navigation implementation status correction

- Correction: Certificates and Main App ↔ Academy User Panel navigation are now implemented; earlier roadmap notes listing them as outstanding are superseded.
- API/table: `academy_certificates`; Principal-only issue/revoke, tenant-scoped; Student reads own records, Ustad reads assigned Students' records. Server resolves identity and generates unique certificate numbers.
- Certificate types: Transfer, Studentship, Completion. Browser print/save-as-PDF template is bilingual. Issuing a Transfer Certificate does not automatically deactivate a Student. See `CERTIFICATE_ISSUANCE_GUIDE.md`.
- Main App Settings now opens the tenant portal through `?academy=CODE`; Portal “মূল অ্যাপ” returns to the Main App and removes the query. See `ACADEMY_USER_PANEL_NAVIGATION.md`.
- Final verification commit `726ad70d86f877d86820353de9ff1ebb141c84f9`: Academy CI `49513958668` PASS; Development Verification `49513958712` PASS.
- Still outstanding: actual self-hosted WebRTC SFU/signaling/media transport and actual participant audio. Jitsi remains independent and unchanged.
- PR #18 remains Draft/Open. No merge, cPanel upload or production DB change.


## 2026-12-15 — First-party Live Audio remaining blocker

- Added `LIVE_AUDIO_SELF_HOSTED_PLAN.md`. Proposed default is a self-hosted LiveKit SFU on a separate institution-controlled VM/VPS; cPanel remains the Academy web/API host.
- LiveKit requires direct WebRTC UDP media ports (default 50000–60000), TCP fallback 7881, secure WebSocket/API behind TLS, public DNS and trusted certificates. Ordinary shared cPanel hosting is not an appropriate SFU host.
- Do not add a LiveKit client dependency, token endpoint, server credentials or “connected” UI until the owner approves the separate VM/VPS and architecture. No credentials are requested from the owner in chat.
- After infrastructure approval: provision server, add short-lived tenant/role-scoped tokens, implement the LiveKitAudioEngine adapter, server-side moderation and signed webhook reconciliation with Hifz attendance.
- Current Hifz attendance records authenticated room presence only; it does not prove audible participation. Jitsi remains separate and unchanged.
