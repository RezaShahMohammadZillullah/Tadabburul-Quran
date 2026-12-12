# Task Status — Tadabburul Quran

Updated: 2026-12-12  
Active branch: `Academy`  
Production branch: `main` (must remain untouched)  
MDOHS roster configuration commit: pending this commit

Status definitions: PASS = verified by actual executed output; FAIL = executed and failed; BLOCKED = unavailable due to an identified limitation; NOT RUN = not yet executed; IN PROGRESS = currently running.

| Workstream | Status | Evidence / next action |
|---|---|---|
| Academy source integration | PASS | PR #1 merged into Academy. |
| main isolation | PASS | Work is confined to Academy; main not modified. |
| MDOHS roster data | PASS | Principal Mr Aminur Rashid; 3 named Ustads; 6 named students with supplied WhatsApp numbers and Primary/Mid/Pro levels. |
| MDOHS authenticated provisioning | NOT RUN | Roster JSON is configuration only; create secure account invitation/bootstrap flow. |
| Hifz UI/API integration | NOT RUN | HifzAcademyDemo still uses localStorage and hard-coded demo users; connect all roles to PHP API. |
| Student/Ustad assignment | PARTIAL | API smoke covers assignment endpoint; no MDOHS front-end workflow yet. |
| New Sabaq/Sabqi/Amukhta | PARTIAL | Data model/UI concepts exist; persist and manage individual ranges through authenticated API. |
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
