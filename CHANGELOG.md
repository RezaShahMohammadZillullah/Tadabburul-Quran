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
