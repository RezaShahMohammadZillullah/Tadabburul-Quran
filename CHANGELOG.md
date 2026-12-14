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
