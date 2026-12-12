# AI Handover — Tadabburul Quran

Updated: 2026-12-12

## Repository and branch rules
- Repository: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran
- Active development branch: `Academy`
- Production branch: `main` (do not modify)
- No cPanel deployment is authorized by this handover.
- Do not replace the application with a new implementation. Continue from the existing React/TypeScript source.

## Source baseline integrated
The complete editable source was integrated into `Academy` from `chatgpt/academy-enterprise-dev` through PR #1:
https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran/pull/1

Merge commit: `f4c59c68b6a40df5a3c4ebf628af88326aa7c503`

The merge preserves the Academy-only branch history and leaves `main` unchanged. The merged source includes:
- React/TypeScript application and Vite configuration.
- Voice parser: `src/utils/voiceCommandParser.ts`.
- Voice regression tests: `tests/voiceCommandParser.test.ts`.
- Hifz demo data and role-specific demo components.
- Enterprise PHP/SQLite API under `public/api/`.
- Audio cleanup script: `scripts/cleanup_academy_audio.php`.
- Standard and Enterprise build modes and pack-generation scripts.

## Product definition
- Standard edition: current free Tadabburul Quran, with no Academy/Madrasa module.
- Enterprise edition: all Standard features plus a separately licensed Madrasa/Hifz Academy system.
- Initial demonstration institution: MDOHS Madrasa.
- Keep Standard and Enterprise data isolated.

## Immediate next steps
1. Run CI on `Academy`: npm dependency installation, TypeScript, voice tests, both Vite builds, PHP syntax and API smoke tests.
2. Review all backend routes and enforce tenant/role authorization consistently.
3. Replace localStorage-backed demo mutations with authenticated API persistence without deleting demo seed data.
4. Verify actual MDOHS roster and supplied contact numbers before importing them. Never invent assignments or phone numbers.
5. Finish approval history, audit trails, CRUD, admissions/releases and reassignment.
6. Verify Jitsi private-room authorization and WhatsApp contact integration.
7. Verify Google Drive backup integrity before 48-hour audio cleanup; permanent Quran/Dua/Azkar assets must be excluded.
8. Produce and inspect Standard/Enterprise Windows installers and cPanel ZIPs.
9. Record actual CI logs, commit IDs and artifact checksums in TEST_REPORT.md.

## Known limitations at handover
- This environment has GitHub repository access but no working local GitHub network route, so npm/PHP commands have not yet been executed locally.
- The merge commit has no GitHub status checks reported at the time this document was written; the Academy-specific CI workflow is being added to enable reproducible verification.
- Do not claim the installers, deployment ZIPs, backend integration or full security review are complete until CI and artifact inspection pass.

## Next AI instructions
Continue on `Academy`. Read this file, TASK_STATUS.md, CHANGELOG.md and TEST_REPORT.md first. Inspect the current source before editing. Keep changes small, tested and committed. Do not touch `main` or deploy to cPanel. Preserve existing application features and demo data.
