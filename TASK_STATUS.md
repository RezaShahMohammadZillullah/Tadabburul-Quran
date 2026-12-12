# Task Status — Tadabburul Quran

Updated: 2026-12-12
MDOHS template commit: `f4e426b3dc06eb7c9140acc50eb7eef03eaa3b99`
Active branch: `Academy`
Source integration merge: `f4c59c68b6a40df5a3c4ebf628af88326aa7c503`

Status definitions: PASS = verified by actual executed output; FAIL = executed and failed; BLOCKED = unavailable due to an identified limitation; NOT RUN = not yet executed; IN PROGRESS = currently running.

| Workstream | Status | Evidence / next action |
|---|---|---|
| MDOHS blank setup template | PASS | `public/config/mdo-hs-madrasa.template.json` committed; 1 Principal, 3 Ustad and 6 Student slots, personal/assignment fields blank. |
| MDOHS API/UI provisioning | NOT RUN | Template documented; next integrate authenticated tenant provisioning and replace localStorage demo state. |
| Branch inventory | PASS | Repository branches inspected; Academy selected. |
| Complete editable source | PASS | PR #1 merged into Academy. |
| main isolation | PASS | PR base was Academy; main not modified. |
| Voice parser implementation | PASS | Parser and regression tests present. |
| Voice regression tests | PASS | CI run #1: 6 test groups passed, 0 failed. |
| npm dependency installation | PASS | CI run #1: npm ci installed 482 packages. |
| TypeScript check | PASS | CI run #1: npm run lint succeeded. |
| Standard production build | PASS | CI run #1: Vite 8.4.2, 1,741 modules transformed. |
| Enterprise production build | PASS | CI run #1: Vite 8.4.2, 1,741 modules transformed. |
| PHP syntax checks | PASS | PHP 8.3 syntax checks passed for five backend/cleanup files. |
| PHP API smoke tests | PASS | CI run #1: authentication, approval, tenant roles, assignment, release, audit and Jitsi-room smoke test passed. |
| Standard cPanel ZIP generation | IN PROGRESS | Latest CI run #17 is building and validating distribution packs. |
| Enterprise local ZIP generation | IN PROGRESS | Latest CI run #17 is building and validating launcher pack contents. |
| ZIP integrity and artifact upload | IN PROGRESS | Latest CI run #17. |
| Genuine native Windows MSI/EXE installers | NOT RUN | Existing enterprise ZIP uses BAT launchers; no native installer project yet. |
| Frontend/API authentication integration | NOT RUN | Hifz demo still uses localStorage-based demo state. |
| Full authorization audit | NOT RUN | Review every API route and cross-tenant access. |
| Student/Ustad CRUD and assignment | PARTIAL | API smoke covers student edit/assignment/release; full frontend workflow not verified. |
| Principal approval and audit history | PARTIAL | API smoke covers approval and audit access; exhaustive history tests pending. |
| Jitsi integration | PARTIAL | API smoke verifies room endpoint; real group audio/video not browser-tested. |
| WhatsApp integration | NOT RUN | Verify only supplied contact numbers and appropriate links. |
| 48-hour audio cleanup | PARTIAL | PHP syntax passes; cleanup runtime, backup retry/failure and permanent-audio exclusion tests pending. |
| Google Drive backup | PARTIAL | Code verifies remote file metadata and size; real OAuth/Drive integration not tested. |
| Automatic updates | PARTIAL | Vite PWA autoUpdate configured; release-to-installed-client update test pending. |
| Live cPanel deployment | NOT AUTHORIZED | Do not deploy. |

The successful initial CI run has a non-fatal large JavaScript chunk warning (>500 kB). No installer is declared release-ready.


## MDOHS setup note
The MDOHS JSON is a blank provisioning template only. It is not connected to the live UI/database yet and must not be treated as a provisioned academy. See `docs/MDOHS-MADRASA-SETUP.md` for field mapping and release gates.
