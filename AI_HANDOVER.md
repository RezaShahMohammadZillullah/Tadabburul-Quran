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

## Immediate remaining work
1. Inspect result of CI run #2 and download/inspect generated ZIP artifacts.
2. Complete API-backed frontend authentication and CRUD; current Hifz demo still has localStorage persistence and demo-role panels.
3. Review every backend endpoint and approval transition for tenant isolation and role enforcement.
4. Verify actual MDOHS roster and contacts from the user's supplied handover; never invent phone numbers or assignments. Preserve original demo data.
5. Verify student admission/release, Ustad reassignment and level grading end to end.
6. Verify Jitsi private-room authorization and WhatsApp contact integration.
7. Test Drive backup against a real configured account and prove remote size/metadata before 48-hour cleanup; permanent Quran/Dua/Azkar audio must never be touched.
8. Produce genuine Windows installers if required. Current Enterprise ZIP contains BAT launchers and creates desktop shortcuts; it is not a native MSI/EXE installer. Standard pack is a PWA/cPanel ZIP, not a native Windows installer.
9. Add browser-level tests and update this handover with exact commit IDs and logs.

## Safety and release gates
- Do not deploy to cPanel or modify `main`.
- Do not claim Windows installer completion based on a ZIP containing batch launchers.
- Do not distribute a package until its contents and behavior have been inspected.
- Do not claim the frontend is securely connected to the API until end-to-end tests pass.

## Next AI instructions
Continue on `Academy`. Read AI_HANDOVER.md, TASK_STATUS.md, CHANGELOG.md and TEST_REPORT.md first. Inspect existing code before editing. Commit focused changes, preserve demo data and functionality, and update the four project documents with actual test results.
