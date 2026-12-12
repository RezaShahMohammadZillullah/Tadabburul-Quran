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
