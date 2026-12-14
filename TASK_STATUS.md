# Task Status — Tadabburul Quran

Updated: 2026-12-12  
Active branch: `Academy`  
Production branch: `main` (must remain untouched)  
MDOHS roster configuration: committed; current Academy HEAD checked 2026-12-12

Status definitions: PASS = verified by actual executed output; FAIL = executed and failed; BLOCKED = unavailable due to an identified limitation; NOT RUN = not yet executed; IN PROGRESS = currently running.

| Workstream | Status | Evidence / next action |
|---|---|---|
| Academy source integration | PASS | PR #1 merged into Academy. |
| main isolation | PASS | Work is confined to Academy; main not modified. |
| MDOHS roster data | PASS | Principal Mr Aminur Rashid; 3 named Ustads; 6 named students with supplied WhatsApp numbers and Primary/Mid/Pro levels. |
| MDOHS authenticated provisioning | BLOCKED | Registration is self-service with approval; config JSON is not imported. Need a one-time, authenticated provisioning flow that creates the named Principal/Ustads/students without embedding passwords or exposing public self-registration. |
| Hifz UI/API integration | BLOCKED | Confirmed current HifzAcademyDemo still reads/writes localStorage and hard-coded demo users. PHP API currently exposes auth, roster, approvals, room, audit and audio upload routes, but no Sabaq/Sabqi/Amukhta lesson or recitation-submission/review endpoints. Implement API contract + endpoints before switching UI. |
| Student/Ustad assignment | PARTIAL | Principal PATCH /students/{id} supports Ustad assignment and level; no MDOHS front-end workflow or initial roster provisioning. |
| New Sabaq/Sabqi/Amukhta | BLOCKED | Current API has no lesson-range persistence endpoints/tables. Add tenant-scoped lesson records with per-student New Sabaq, Sabqi and Amukhta ranges, assignment history and validation. |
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
