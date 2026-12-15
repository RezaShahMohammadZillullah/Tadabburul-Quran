# Changelog

## 2026-12-12 — Academy source integration and first CI verification
- Merged the complete editable React/TypeScript source and Enterprise Academy groundwork into `Academy` through PR #1.
- Preserved Academy-only history; `main` was not modified.
- Integrated the existing Romanized Bangla/natural-language voice parser and its regression suite.
- Integrated Hifz Academy demo components/data, PHP/SQLite API, Google Drive helper and audio cleanup script.
- Added AI_HANDOVER.md, TASK_STATUS.md, CHANGELOG.md and TEST_REPORT.md.
- Added Academy branch verification workflow.
- First CI run passed: npm ci (482 packages), six voice test groups, TypeScript check, Standard and Enterprise production builds, five PHP syntax checks and PHP API smoke tests.
- Expanded CI to build and integrity-check the Standard cPanel ZIP and Enterprise local ZIPs, then upload them as a workflow artifact. Results pending.
- No cPanel deployment was performed.
- Genuine native Windows MSI/EXE installers and API-backed frontend integration remain incomplete.


## 2026-12-14 — Hifz Academy live role restoration
- Merged PR #12 (`e8577bc51d5043dc8f0bacecbace48ef35870997`) to restore full Student, Ustad and Principal Demo experiences on tenant-scoped live data.
- Added persisted masking/Peek Count recitation telemetry, actual audio Blob upload, active lesson-type mapping and review progression.
- Enforced Primary Ustad assignment during Student approval and login; retained assignment history and approved/active Ustad checks.
- Added tenant branding API and Principal settings; Vartex identity/footer; deferred invisible Jitsi observer.
- Follow-up empty-assignment UI commit: `c8a00fbb77507d810c0e1841a6f3dd8ef0254003`.
- CI and Academy verification passed on commit `c8a00fbb77507d810c0e1841a6f3dd8ef0254003`.
- Generated and integrity-checked staging package; SHA-256 `a260d8e5ab6bd88873cf61b0fd0c81bd11f532b8997dffbe2706d2a48dedd3d8`. No cPanel deployment performed.


## 2026-12-14 — Demo Madrasa parity restoration and Principal controls (PR #17)
- Restored the Principal live Hifz monitoring panel and connected Ustad batch-room status to an Academy-scoped SQLite table/API with Ustad ownership, assigned-Student visibility, Principal oversight and a 180-second heartbeat expiry.
- Reconnected Academy identity and Principal audio-storage summary to authenticated tenant/API data, including file count, server MB and 48-hour retention.
- Added Principal Student Register CSV export; restored visible Attendance Register and Live Class Settings while collapsing only the seven-day schedule.
- Restored delivery feedback for Principal instructions and Ustad reminders; preserved Demo notification recipient scope for a selected Student and their Primary Ustad; added Ustad-only review requests for inspected submissions.
- Kept the same Demo Hifz Student/Ustad/Principal view components; live-only role restrictions preserve the Principal approval workflow.
- Invisible Jitsi observer remains deferred. Principal's visible Hifz observer joins muted by default; actual Hifz modal mute-all/per-student Jitsi moderation remains a known unimplemented integration.
- CI and Academy verification passed on `d77a4f5bbb0ac7e577725673d5322714f2c06da8` (runs `49333119391` and `49333119396`).
- PR #17 remains open. No cPanel deployment or live database modification performed.

## 2026-12-15 — Persist completed Ustad audio listening
- Added an idempotent `listened_at` SQLite column migration for Hifz recitations; existing rows and database files are preserved.
- Added an Academy- and assigned-Ustad-scoped endpoint to record completion after audio playback.
- Ustad audio completion is accepted only when at least 90% of the audio's played ranges were heard; seeking directly to the end does not count.
- Ustad queue distinguishes `শোনার বাকি` from `শোনা হয়েছে · মূল্যায়ন বাকি`; reviewed/retry decisions remain unchanged.
- Added API smoke-test coverage for Ustad-only authorization, persistence and idempotency. CI/build/browser verification is still pending.


## 2026-12-15 — Central Student Credentials Management (PR #17)
- Added a cross-Academy Student Credentials directory and CSV export for Vartex Admin; Principal access is strictly limited to their own Academy.
- Export includes Student ID/Roll, contact login identifiers, Academy, account/profile status and Last Login. Existing passwords/password hashes are never exposed or exported.
- Added individual, auditable password reset for Vartex Admin and Principal. The random temporary password is shown once; the Student must change it on next login.
- Added additive SQLite migration; existing student records and password hashes are preserved unless explicitly reset.
- Added API smoke coverage for both administrative roles, one-time temporary login, forced password change and restored access.


## 2026-12-15 — On-demand Live Audio Classes
- Principal and Ustad can start additional live audio classes at any time, without changing preset Fajr/Maghrib timetable.
- Principal may assign an active Ustad; Ustad-created classes are automatically assigned to their creator.
- Students see new sessions immediately and use the existing join and attendance workflow.
- Added additive SQLite migration preserving existing scheduled classes, attendance and linked recordings while allowing multiple ad-hoc sessions.


## 2026-12-15 — Authenticated Hifz room presence (PR #18)
- Added additive tenant-scoped `hifz_live_attendance` storage without altering legacy Jitsi/WhatsApp attendance records.
- Student room join/heartbeat/leave derives identity from the authenticated server session; the client cannot choose the recorded name or user ID.
- Principal and assigned Ustad can view and verify/reject Hifz room presence within their Academy scope.
- Central Attendance Register includes Hifz room presence with a clear disclosure that this is room presence, not verified audio transmission while the first-party audio server is unavailable.
- Added stale-presence cleanup and automatic closure when an Ustad stops the room.
- Added PHP API smoke tests for the authenticated Hifz attendance lifecycle. Runs `49505789156` and `49505789180` passed on `9da8d8d4`; callback-stability follow-up `33c7480` is being re-tested.
- PR #18 remains Draft; no merge or cPanel deployment.


## 2026-12-15 — Shared Student contacts and safe legacy migration
- Student accounts may share guardian email/mobile; Student login still requires the unique Student ID plus contact.
- Staff email/mobile uniqueness and Student/staff cross-role email collision checks remain enforced.
- Legacy users-table migration removes the old global email uniqueness constraint while preserving user IDs, Student profile foreign keys and `must_change_password` flags.
- Added legacy migration smoke test and API tests for shared Student contacts and Principal-approved shared-email changes.
- Commit `939cd35b57c2671288b93aa59b28de446013c7e1`: Academy CI `49507287375` PASS; Development Verification `49507287565` PASS.


## 2026-12-15 — CSV/XLSX bulk roster import
- Added Principal/Vartex Admin-only CSV and XLSX roster import for Students and Ustads.
- Added generated Student IDs (`ACADEMYCODE-S-######`), stable Ustad IDs (`U-######`), one-time temporary passwords, forced password change, pending approval, row-level errors and downloadable one-time credentials.
- Added bounded first-sheet XLSX parser using PHP ZipArchive and DOM/XML; max 100 rows and 5 MB. See `ROSTER_IMPORT_GUIDE.md` for cPanel requirements.
- Verified on `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce`: Academy CI `49509855103` PASS; Development Verification `49509855060` PASS.
- Hifz Live Room attendance integration, actual WebRTC media server, certificates and Main App ↔ User Panel navigation remain outstanding.


## 2026-12-15 — Hifz Live Room attendance
- Hifz Live Room join/heartbeat/leave presence is recorded from the authenticated Student session, tenant-scoped and assigned-Ustad scoped; no manual name entry.
- Central Attendance Register displays room presence, stale records close automatically after 90 seconds, and Principal/assigned Ustad can verify/reject.
- Jitsi attendance remains separate and unchanged. Hifz presence is not proof of audio participation; actual self-hosted WebRTC media/signaling remains outstanding.
- Existing API tests passed on `5f4b61ab4e9888815d788212a7a3f7aeef81c5ce`; follow-up stale-presence test and production room-status fallback fix are in `606d05483538f923e5ee12b177bb663fa66b446e` pending CI.


## 2026-12-15 — Attendance session filter and final verification
- Fixed `GET /live/attendance?sessionId=...` to return only scheduled-session attendance; Hifz room-presence rows have no `session_id` and remain in the unfiltered Central Register.
- Hardened tests to identify attendance by `record_type` and `source`, preventing independent Hifz/live-session row IDs from being confused.
- Added stale Student heartbeat auto-close regression coverage and corrected production room-status fallback.
- Commit `f589baba0ad7d9b431853e48920d87c823b68849`: Academy CI `49511218659` PASS; Development Verification `49511218567` PASS.


## 2026-12-15 — Academy certificates and User Panel navigation
- Added tenant-scoped Transfer, Studentship and Completion certificate records and APIs; Principal-only issue/revoke with audit reason; Student self-only and assigned-Ustad read-only visibility.
- Added unique certificate numbers, bilingual browser-print template, and Print/Save as PDF. See `CERTIFICATE_ISSUANCE_GUIDE.md`.
- Added Main App Settings entry for Academy Code → `?academy=CODE` User Panel; Portal back link clears query and returns to Main App. See `ACADEMY_USER_PANEL_NAVIGATION.md`.
- Verified on `726ad70d86f877d86820353de9ff1ebb141c84f9`: Academy CI `49513958668` PASS; Development Verification `49513958712` PASS.
- Remaining: actual self-hosted WebRTC SFU/signaling/media transport; Jitsi remains separate.


## 2026-12-15 — Self-hosted Live Audio deployment plan
- Added `LIVE_AUDIO_SELF_HOSTED_PLAN.md` proposing self-hosted LiveKit SFU, separate VM/VPS, public DNS/TLS, UDP/TCP ports, server-issued role-scoped tokens, moderation and webhook-based attendance reconciliation.
- No server provisioned, no secrets added, and no media transport claimed as operational. Jitsi remains independent.
