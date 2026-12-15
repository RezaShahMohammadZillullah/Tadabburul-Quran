# Task Status — Tadabburul Quran

Updated: 2026-12-15  
Active branch: `fix/academy-pilot-followup-features` (PR #18 Draft; base `Academy`)  
Production branch: `main` (must remain untouched)  
MDOHS roster configuration: committed; current Academy HEAD checked 2026-12-12

Status definitions: PASS = verified by actual executed output; FAIL = executed and failed; BLOCKED = unavailable due to an identified limitation; NOT RUN = not yet executed; IN PROGRESS = currently running.

| Workstream | Status | Evidence / next action |
|---|---|---|
| Academy source integration | PASS | PR #1 merged into Academy. |
| main isolation | PASS | Work is confined to Academy; main not modified. |
| MDOHS roster data | PASS | Principal Mr Aminur Rashid; 3 named Ustads; 6 named students with supplied WhatsApp numbers and Primary/Mid/Pro levels. |
| MDOHS authenticated provisioning | BLOCKED | Registration is self-service with approval; config JSON is not imported. Need a one-time, authenticated provisioning flow that creates the named Principal/Ustads/students without embedding passwords or exposing public self-registration. |
| Hifz UI/API integration | IN PROGRESS | PR #12 restored the shared Demo Student/Ustad/Principal views on tenant API data. PR #17 restores Principal parity panels, server-backed Hifz batch-room status, CSV roster export, notification delivery feedback and authenticated Academy storage metrics. CI passes; manual browser acceptance remains. |
| Student/Ustad assignment | PASS (API/CI) | Principal approval requires an approved/active Primary Ustad; assignment history is retained; live Ustad profile edits are read-only outside Principal approval. |
| New Sabaq/Sabqi/Amukhta | PASS (API/CI) | Active lesson ranges, Student audio submissions, Ustad review, Pass/Retry and Sabaq progression are integrated through tenant-scoped API routes. |
| Voice parser implementation | PASS | Parser and regression tests present. |
| Voice regression tests | PASS | CI run #18 passed. |
| npm dependency installation | PASS | CI run #18 passed npm ci. |
| TypeScript check | PASS | CI run #18 passed. |
| Standard production build | PASS | CI run #18 passed. |
| Enterprise production build | PASS | CI run #18 passed. |
| Standard cPanel ZIP generation | PASS | CI run #18 generated and ZIP-integrity-checked distribution packs. |
| Generic Enterprise cPanel ZIP generation | PASS | CI run #18 generated and ZIP-integrity-checked generic Enterprise ZIP; not MDOHS-ready. |
| Enterprise local ZIP generation | PASS | CI run #18 generated and checked local demo ZIPs; not a native installer. |
| PHP syntax checks | PASS | CI run #18 passed PHP 8.3 syntax checks. |
| PHP API smoke tests | PASS | CI run #18 passed authentication, approval, tenant roles, assignment, release, audit and Jitsi-room smoke tests. |
| 48-hour audio cleanup safety tests | PASS | CI run #18 passed automated retention/permanent-audio safety tests. |
| Google Drive real OAuth/backup | PARTIAL | Code exists; live OAuth/Drive integration still needs real configuration and test. |
| Jitsi real audio/video | PARTIAL | Room endpoint smoke-tested; browser audio/video session not verified. |
| WhatsApp contact workflow | NOT RUN | Roster numbers entered as WhatsApp fields; UI links/permissions not verified. |
| Full authorization audit | NOT RUN | Review every API route and cross-tenant access. |
| MDOHS-branded cPanel ZIP | NOT RUN | Build only after API-backed MDOHS UI and provisioning pass release gates. |
| Genuine native Windows MSI/EXE | NOT RUN | Existing local package uses BAT launchers, not native installers. |
| Live cPanel deployment | NOT AUTHORIZED | Do not deploy; user handles cPanel. |

## MDOHS configuration
See `docs/MDOHS-MADRASA-SETUP.md` and `public/config/mdo-hs-madrasa.template.json`. The JSON records the supplied roster but does not create accounts or activate a live tenant. The generic Enterprise cPanel ZIP from CI run #18 is not the requested finished MDOHS trial package.


## API inspection note (2026-12-12)

A direct inspection of `public/api/index.php` and `public/api/lib.php` confirms that the current backend supports session login, approval workflow, student/Ustad roster reads, Principal-managed student profile updates and Ustad assignment, private-room URL generation, audit logs and audio uploads. It does **not** yet expose authenticated endpoints or database tables for Hifz lesson ranges, recitation submissions, Ustad evaluation/word marks or student feedback history. The existing audio endpoint stores files but does not create a recitation/submission record. Therefore the Hifz UI cannot safely be switched to API-backed operation by merely replacing localStorage calls. These are explicit implementation blockers and must pass tests before the MDOHS cPanel ZIP is labelled ready.


## Hifz API implementation update (2026-12-12)

- Added tenant-scoped SQLite tables: `hifz_lessons`, `hifz_recitations`, and `hifz_review_marks`.
- Added authenticated routes for lesson list/create/status updates and recitation list/submit/review. Principal is academy-scoped; Ustad is restricted to assigned students; Student is restricted to own lesson/submission records. CSRF is required for writes.
- Extended `tests/php_api_smoke.sh` to exercise creation of New Sabaq/Sabqi/Amukhta lessons, student submission, Ustad review and review retrieval.
- Updated `docs/MDOHS-MADRASA-SETUP.md` with the API contract and remaining release gates.
- Not yet verified by a CI run after the API changes. UI remains localStorage/demo-backed; provisioning/invitation, UI connection, browser tests and MDOHS cPanel package remain incomplete. Do not distribute as ready.


## Password policy update (2026-12-13)

- User-approved minimum: Vartex Admin 8 characters; Principal, Ustad and Student 6 characters.
- Updated `public/api/index.php` registration and first-admin bootstrap validation on the `Academy` branch.
- Updated `tests/php_api_smoke.sh` to verify 7-character Admin and 5-character student passwords are rejected, while 8-character Admin and 6-character role passwords are accepted by the full workflow.
- Source changes are committed to `Academy` only. Live cPanel deployment and first Admin bootstrap remain pending user-run deployment; no credentials are stored in source or sent to ChatGPT.

## MDOHS registration form correction (2026-12-13)

- Updated `src/components/hifz/MdoHsAcademyPortal.tsx` on `Academy`: self-registration now displays and enforces a 6-character minimum for Principal, Ustad and Student passwords, matching the approved backend policy.
- Removed the incorrect hard-coded `designation: 'Principal'` from every registration request; role is sent from the selected registration role.
- Login helper text now also mentions Vartex Admin.
- Commit: `65b3911b57fcc7d88428f3497acd18781e56bc7c`.
- Not yet deployed to cPanel. Rebuild the Academy frontend and upload the updated build before the live registration form changes. Build/type-check and browser registration test still need to be run.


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

## Release package — PR #17 staging build
- Latest PR head: `e705863a5906b562b02c132d34ec156bd642b190` (documentation-only commits after verified application-code head `d77a4f5bbb0ac7e577725673d5322714f2c06da8`).
- Academy CI run: `49334442863` — PASS.
- Academy development verification run: `49334443043` — PASS.
- Staging workflow artifact: `academy-enterprise-cpanel-staging`, ID `16779382540`, expires 2026-12-28.
- Independently extracted inner package: `academy-update-staging-cpanel-pr17-final.zip`; SHA-256 `bdd90f5051d0d39b5889ccf33ad29cbea8353126c1a34c2da9153bd9d5532e59`.
- Inner ZIP integrity: PASS; 1,185 files; 19,025,072 bytes. PWA and API paths use `/academy-update/`.
- Verified package contains the new `hifz_live_rooms` table/routes and frontend bundle; no `academy.sqlite`, `config.php`, private directory or audio-storage directory is included.
- Package target: `https://academy.vartexengg.com/academy-update/` only. Preserve existing cPanel private config, database and storage during any manual staging update.
- No PR merge, cPanel upload or deployment has been performed.

## Remaining release gates
1. Owner manually uploads the package into the existing staging folder only, following `ACADEMY-STAGING-CPANEL-SETUP.md`; keep the live application and private live database untouched.
2. Verify staging health endpoint and isolated private database/audio paths.
3. Run browser tests with test accounts for Student/Ustad/Principal: assignment, masking, 4-second peek, audio submission, review, Pass/Retry, notifications, lesson progression and tenant separation.
4. Verify Jitsi class sessions and attendance on staging.
5. Verify real Google Drive OAuth/remote archive and 48-hour cleanup on the actual hosting account.
6. Confirm MDOHS roster and assignments from owner-approved records; do not invent names, phone numbers or data.
7. Native Windows MSI/EXE installers remain out of scope/unverified; current packages are web/PWA/cPanel distributions.


## 2026-12-14 — PR #17 Demo baseline parity audit

- PR: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/pull/17
- Branch: `fix/principal-demo-parity-and-roster-csv`; base: `Academy`; head at audit: `d77a4f5bbb0ac7e577725673d5322714f2c06da8`.
- Product rule: Demo Madrasa remains the UI and Feature Baseline. Academy is its tenant-isolated implementation, not a redesign.
- Reused the same `HifzStudentView`, `HifzUstadView`, and `HifzPrincipalView` components. Live-only restrictions are explicit: Ustad cannot create accounts or edit Student identity/contact/assignment fields; Principal approval remains the authority.
- Restored Principal monitoring panel and connected it to Academy-scoped `hifz_live_rooms` state. Ustad can start/stop only their own room; Principal sees active Ustads in the same Academy; Student sees only their assigned Primary Ustad's room. Ustad heartbeat expires after 180 seconds.
- Principal dashboard uses authenticated Academy name/code and `/storage/summary` for actual active audio file count, server MB and 48-hour retention. Missing API data is not replaced with an estimate in live Academy.
- Restored Principal Ustad supervision/instruction panel, targeted Ustad review request, Demo-compatible Student+Primary-Ustad notification scope, and API success/error feedback. Ustad reminders also report delivery failures.
- Added UTF-8 CSV export for Principal Student Register (Roll, Student, Level, Primary Ustad, Account Status).
- Only the seven-day Fajr/Maghrib schedule is collapsed by default. Attendance Register and Academy Live Class Settings remain visible.
- Principal's Hifz batch-room observation is visible, not invisible: the room is the same per-Ustad Hifz room; Principal starts muted and participants can see the Principal. Invisible observer remains deferred.
- Known limitation, not claimed as complete: Hifz modal's per-student mic-state and mute-all controls still update the Demo-style local UI state; they are not yet wired to Jitsi participant mute commands. The scheduled Jitsi room's controls are separate. A true Jitsi moderation integration needs a separate verified implementation.
- Live status limitation: the `is_live` flag is Ustad-controlled and refreshed by the Academy portal heartbeat; it is not a Jitsi server participant-presence event. If the portal stays open after the Jitsi tab closes, the panel can remain live until the Ustad stops it or heartbeat expires.
- Hifz batch-room status table is created idempotently by the API; no manual SQLite migration or database replacement is required.
- No merge, cPanel upload or deployment has been performed.

## PR #17 automated verification

- Academy CI run `49333119391` — SUCCESS on `d77a4f5bbb0ac7e577725673d5322714f2c06da8`.
- Academy development verification run `49333119396` — SUCCESS on the same commit.
- Passed: voice regression tests; TypeScript; Standard and Enterprise builds; cPanel distribution ZIP generation and integrity/edition checks; staging PWA/API path checks; PHP syntax; API authorization/persistence smoke tests; 180-second Hifz room heartbeat expiry; 48-hour audio retention and permanent-audio safety tests.
- Staging artifact: `academy-enterprise-cpanel-staging`, artifact ID `16779381641`, expires 2026-12-28.
- Verified distribution artifact: `tadabbur-academy-distribution-packs`, artifact ID `16778832062`, expires 2026-12-28.
- These artifacts are build outputs only; no hosting deployment has occurred.

## 2026-12-15 — Ustad audio listening state
- Implementation committed on PR #17 branch: `listened_at` schema migration, tenant/assigned-Ustad scoped POST endpoint, frontend playback-completion tracking, and distinct queue status.
- Completion requires at least 90% cumulative played-range coverage; pause/partial playback and seek-to-end do not mark listened.
- Review status remains `submitted` until Ustad evaluation; final statuses remain `reviewed` or `needs_revision`.
- API smoke test extended for role authorization, timestamp persistence and idempotency.
- CI has not run for these commits; TypeScript/PHP/API smoke and staging browser acceptance are not yet verified. No merge or deployment.


## 2026-12-15 — Student Credentials Management (PR #17)
- Added a Principal-scoped and Vartex Admin global Student Credentials directory with Academy, Student ID/Roll, Email, Mobile, account/profile status and Last Login.
- Added UTF-8 BOM/CRLF CSV export with spreadsheet formula-injection protection.
- Added authorized, audited Student password reset. A random 12-character temporary password is returned once and is never stored in plaintext or written to audit metadata.
- Added an additive SQLite `must_change_password` migration. A reset forces the Student to choose a new password on the next login before accessing normal API routes.
- Existing password hashes are preserved unless an authorized Principal/Vartex Admin explicitly resets an account. No bulk password reset is performed.
- Vartex Admin minimum password length remains 8; Student/Principal/Ustad minimum remains 6.
- Automated verification: PASS — Academy CI run `49363973725`; development verification run `49363973804`. TypeScript, Standard/Enterprise builds, PHP syntax, credential authorization/reset/forced-change smoke tests, staging ZIP integrity and 48-hour audio safety all passed. Real-browser staging acceptance remains.


## 2026-12-15 — On-demand Live Audio Classes
- Added additional `adhoc` live sessions alongside scheduled Fajr/Maghrib classes. Principal and active Ustad can start a session immediately, independent of preset prayer times.
- Principal may optionally assign an active Ustad; Ustad-created sessions are assigned to the creator. Session title and duration (15–180 minutes) are stored; the portal offers 30/45/60/90/120/180-minute choices.
- Newly created sessions are immediately `live`, use a unique room name, appear in the Academy's live-session list for Students, and reuse existing attendance/recording pipeline.
- SQLite migration rebuilds `live_sessions` transactionally, preserves existing IDs/rows and child references from attendance/audio. Multiple on-demand sessions per date are allowed; Fajr/Maghrib uniqueness remains enforced.
- API smoke coverage PASS: Principal/Ustad creation, creator assignment, Student denial, Student attendance + Ustad verification. Academy CI and development verification both passed. Real class-time audio/provider test remains with user.


## PR #18 follow-up status (2026-12-15)

- PR #18 remains Draft/Open against `Academy`; it is not merged or deployed.
- Added tenant-scoped `hifz_live_attendance` with authenticated room presence, heartbeat, leave duration, stale cleanup and staff verification.
- Central Attendance Register now includes Hifz room presence while retaining existing Jitsi/WhatsApp records and workflows.
- Added regression tests for Student identity, assigned-Ustad restriction, join/heartbeat/leave, register display and Ustad verification.
- CI runs `49505789156` (Academy CI) and `49505789180` (Development Verification) passed on `9da8d8d48eb923b9c4d69760e67a7e93b4f780f0`.
- Follow-up callback-stability commit `33c748049885ebce8b77cc00d34aa208f9439d4d` is being re-tested.
- No cPanel upload, deployment, merge or production database change was performed.


## 2026-12-15 — Shared Student contacts and legacy migration verified

- Different Student accounts may share the same guardian email/mobile; login remains Student ID + email/mobile.
- Staff email/mobile uniqueness remains enforced, including Student/staff cross-role collision protection.
- Legacy SQLite users migration detects and removes the old global email UNIQUE constraint while preserving user IDs, Student profile foreign keys and existing `must_change_password` values.
- Dedicated migration smoke test confirms the above against a legacy database with an existing Student record.
- API smoke tests cover duplicate Student email/mobile registration and Principal-approved shared Student email changes.
- Commit `939cd35b57c2671288b93aa59b28de446013c7e1`: Academy CI run `49507287375` PASS; Development Verification run `49507287565` PASS.
- PR #18 remains Draft/Open; no merge, cPanel upload or deployment.


## 2026-12-15 — Bulk roster import implementation complete

- Added Principal/Vartex Admin-only CSV and XLSX import for Students and Ustads.
- Limit: 100 data rows and 5 MB per upload; XLSX reads the first worksheet and requires PHP ZipArchive + DOM/XML. See `ROSTER_IMPORT_GUIDE.md`.
- Blank Student IDs are generated as `ACADEMYCODE-S-######`; Ustad IDs are stable `U-######` values derived from immutable account IDs and shown in the Academy directory.
- Imported accounts remain pending for Principal approval; Students require active Ustad assignment during approval. Temporary passwords are generated once, returned only in the import response, and `must_change_password=1` is set.
- Added row-level error reporting and one-time credential CSV download. Existing records are never overwritten.
- Final verification on commit `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce`: Academy CI `49509855103` PASS; Development Verification `49509855060` PASS.
- Shared Student guardian email/mobile support and legacy migration preservation are also covered by passing tests.
- Still outstanding: authenticated Hifz Live Room attendance integration, real self-hosted WebRTC media/signaling server, certificates, and Main App ↔ User Panel navigation.
- PR #18 remains Draft/Open. No merge, cPanel upload, deployment or production DB modification.


## 2026-12-15 — Attendance implementation audit correction

- Correction: Hifz Live Room presence attendance is already implemented in this branch; do not build a duplicate system.
- Student identity is taken from the authenticated API session and active `student_profiles` row; no manual name entry or client-supplied student identity is trusted.
- Join/heartbeat/leave is recorded in tenant-scoped `hifz_live_attendance`; one-open-row uniqueness prevents duplicate active presence. The room must be live with a fresh Ustad heartbeat, and the Student must be assigned to that Ustad.
- `GET /live/attendance` includes Hifz room presence in the Central Attendance Register, automatically closes stale Student presence after 90 seconds, and limits Student/Ustad/Principal visibility by role and academy. Principal and the assigned Ustad can verify/reject records.
- Existing API smoke tests on commit `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce` passed the join/heartbeat/leave, wrong-Ustad rejection, authenticated identity, register visibility and Ustad verification flow.
- Follow-up commit `606d05483538f923e5ee12b177bb663fa66b446e` adds explicit stale Student-presence closure coverage and the production fallback fix preventing a demo “live” state before server status loads. Awaiting its CI result.
- This attendance is room-presence only; it does not prove audio was heard. The actual self-hosted WebRTC SFU/signaling/media transport remains outstanding. Jitsi is unchanged.


## 2026-12-15 — Final attendance + roster regression verification

- Final feature commit `f589baba0ad7d9b431853e48920d87c823b68849`.
- Academy CI run `49511218659` PASS; Development Verification run `49511218567` PASS.
- Hifz Live Room presence: authenticated Student identity, assigned-Ustad room restriction, join/heartbeat/leave, 90-second stale-presence auto-close, Central Attendance Register, Principal/assigned-Ustad verification.
- Session-specific `GET /live/attendance?sessionId=...` now excludes Hifz room-presence rows because they are not attached to a scheduled live session. Unfiltered Central Register still merges both record types.
- Student production view no longer shows a demo-live room before server room status is loaded.
- CSV/XLSX roster import, generated Student/Ustad IDs, one-time passwords, pending approval and forced first-login password change remain verified.
- Shared Student contact/migration tests remain PASS. Jitsi webhook and attendance behavior remain unchanged.
- Still outstanding: actual self-hosted WebRTC SFU/signaling/media transport, certificate issuance, and Main App ↔ User Panel navigation.
- PR #18 remains Draft/Open. No merge, cPanel upload, deployment or production DB modification.


## 2026-12-15 — Certificates and Main App/User Panel navigation completed

- Added tenant-scoped `academy_certificates` storage and Principal-only issue/revoke API.
- Added Transfer (TC), Studentship (SC), and Completion (CC) certificates with unique `ACADEMYCODE-TYPE-YYYY-######` numbers, server-resolved Student/Guardian/Academy identity, issue/effective dates, course/reason/remarks, audit logging and revocation history.
- Principal issues/revokes; Student sees own; Ustad sees currently assigned Students' certificates. Transfer issuance does not automatically alter enrollment status.
- Added bilingual print layout with browser Print/Save as PDF. See `CERTIFICATE_ISSUANCE_GUIDE.md`; institutional wording/logo/address/seal should be reviewed/provided before official use.
- Added Main App Settings → Academy User Panel entry using the existing `?academy=CODE` route. Portal “মূল অ্যাপ” closes the panel and removes the query. See `ACADEMY_USER_PANEL_NAVIGATION.md`.
- Final feature/test commit `726ad70d86f877d86820353de9ff1ebb141c84f9`: Academy CI `49513958668` PASS; Development Verification `49513958712` PASS.
- Remaining major engineering task: actual self-hosted WebRTC SFU/signaling/media transport. Current LiveAudioEngine remains an interface contract; Hifz attendance records room presence only. Jitsi remains separate.
- PR #18 remains Draft/Open; no merge, cPanel upload, deployment or production DB modification.


## 2026-12-15 — First-party audio server boundary

- Added `LIVE_AUDIO_SELF_HOSTED_PLAN.md` proposing a self-hosted LiveKit SFU as the default architecture, pending owner approval.
- The existing cPanel PHP API can continue handling Academy authentication, tenant rules, room permissions and signed attendance; the SFU itself needs a separate VM/VPS with public DNS/TLS, persistent service and direct UDP/TCP firewall access.
- Official LiveKit defaults include TCP 7880/7881 and UDP 50000–60000, with optional TURN ports. This is not suitable to host inside the existing shared cPanel document root.
- No VM/VPS was purchased or provisioned. No LiveKit SDK/dependency, credentials, token endpoint or media transport was added. Current LiveAudioEngine remains an interface contract and the room must stay visibly unconfigured.
- Actual media transport is the only major remaining engineering blocker; it requires the owner's infrastructure decision. Jitsi remains separate.
