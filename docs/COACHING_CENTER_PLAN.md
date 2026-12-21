# Coaching Center Edition — Refactor Plan (branch: coaching-center)

## OWNER INTENT (what the owner asked for)
Turn the existing online madrasa (Academy) app into an online coaching/school platform WITHOUT changing its structure and features, so that a new institute (admission coaching, O/A level, school, other subjects) is created by replacing config + syllabus/content only. The madrasa app itself must keep working exactly as before.
Standing rules: `main` is never modified until the owner says final and gives permission; all work stays on branch `coaching-center`; `main` is protected by the GitHub ruleset "Main Protection" (active, verified 2026-12-20).
Owner decisions: separate deployment per institute; first target admission coaching (university admission + O/A level); MySQL acceptable; UI Bangla + English.
Owner permission: Claude may continue working autonomously on `coaching-center` (push to this branch only) until it needs to write to `main`.

## PROGRESS TRACKER (updated after every step; newest status here)
Last updated: 2026-12-21 (P3a done)

| Phase | What | Status |
|---|---|---|
| Setup | Branch `coaching-center` created from Academy, pushed | DONE |
| Setup | `main` protection ruleset verified active | DONE |
| P0 | Read-only audit (docs/COACHING_CENTER_AUDIT.md) | DONE |
| P1 | Institution config + terminology map + feature flags + `coaching` edition shell + per-institute branding (manifest, HTML head) | DONE (code + tests; not yet deployed anywhere) |
| P1b | Terminology layer (Ustad->Teacher/শিক্ষক, Principal->Admin/অ্যাডমিন, Madrasa->Coaching Center in coaching builds) + bilingual (bn/en) generic portal screens: messages, errors, notices, credentials/import/password screens, role-view generic labels | DONE (Quran/recitation-specific wording intentionally deferred to P3/P4, where those screens are replaced by generic content/class screens) |
| P2 | Coaching edition hides madrasa-only sections (Quran lesson workspace, lesson-assignment form, prayer-time live schedule/settings, recitation audio storage, Ustad device notifications); login/header branded from institute config; role names via terminology map; DB roles unchanged | DONE (verified by real render in jsdom, bn + en: `npm run smoke:coaching`) |
| P3a | DB driver layer: `ACADEMY_DB_DRIVER=mysql` runs the existing API on MySQL/MariaDB (generated schema, SQL dialect translator, trigger/partial-index equivalents); SQLite stays the default and unchanged | DONE (same end-to-end results on SQLite and MariaDB 10.11: `npm run test:api`) |
| P3b | Generic content tables (subjects/chapters/lessons/materials), written dialect-neutral so they run on both drivers | TODO (next) |
| P4 | Coaching modules: courses, batches/routine, recorded+live classes, MCQ mock tests, assignments, results/rank, fees, notices | TODO |
| P5 | Content packs (CSV/JSON syllabus import), demo pack for admission + O/A level | TODO |
| P6 | New-institute provisioning script, staging test, owner review, final (main only with owner permission) | TODO |

## PROGRESS LOG
- 2026-12-20: Branch created and pushed; plan + P0 audit written; owner decisions recorded; main protection verified. Starting P1.
- 2026-12-21 (P3a): added `public/api/db.php` (driver selection, SQLite->MySQL SQL translator, typed statement binding for `LIMIT ?`, schema installer), generated `public/api/schema.mysql.sql` from the SQLite DDL by `scripts/gen_mysql_schema.py` (25 tables, FKs, 4 trigger equivalents, partial unique indexes via generated columns, utf8mb4_bin to keep SQLite's case-sensitive semantics). `lib.php` `api_db()` branches to MySQL only when `ACADEMY_DB_DRIVER=mysql`; default path untouched. Small fix on both drivers: duplicate student ID / staff e-mail trigger errors now return 409 instead of 500. Verified with a real HTTP flow (bootstrap admin, login, create academy, register + approve principal/teacher/students, duplicate checks, notifications, branding, audit log) on SQLite and MariaDB 10.11: identical results. Config names documented in `enterprise-config.example`. Not yet tested on a real cPanel MySQL (older MySQL 5.7 may need checks).
- 2026-12-20 (P2): in coaching builds the portal no longer mounts the Quran lesson workspace and hides: lesson assignment form (surah/ayah), daily live audio class schedule + prayer-time settings, Storage & Backup (recitation audio), Ustad submission notifications. Login card and header use the institute name; default brand colour from config. Fixed a side effect of the P1b bulk edit (accidental nested tx(tx()) calls). Added `scripts/coaching-smoke` (`npm run smoke:coaching`): renders the real coaching shell in jsdom in Bangla and English and fails if Tadabbur/Quran/prayer/Main-App text is visible. Result: SMOKE OK, no console errors. What remains visible to coaching users today: login/registration, account & credentials management, roster CSV import, notices, certificates, attendance register, branding/identity. The role dashboards themselves are empty until P4 adds the coaching modules.
- 2026-12-20 (P1b part 2): StudentCredentialsManager (import, passwords, lists) fully bilingual; generic labels in Principal/Student/Ustad views (close, dismiss notice, not assigned, sending/done/failed states, instruction messages) bilingual. Remaining Bangla-only text is Quran/recitation specific (surah/ayah ranges, sabaq/sabqi/amukhta, recitation review, audio-room modal) and is deferred to P3/P4 because those screens get replaced for coaching. Merged latest Academy (PR #46, no overlap). Next: P2.
- 2026-12-20 (P1b part 1): `src/config/localize.ts` added; all 7 per-file `tx` helpers now use `makeTx()` which applies the coaching vocabulary (identity in Standard/Enterprise). ~45 Bangla-only portal messages in MdoHsAcademyPortal now have English. Note: in the English UI of the madrasa app these messages now show English instead of Bangla (intended fix). Tests 21/21, lint clean, enterprise+coaching builds OK.
- 2026-12-20 (P1 done): added `src/config/institution.ts` (config, bilingual terminology for madrasa + coaching, feature flags, per-institute overrides), `src/config/edition.ts` (edition resolver; Standard/Enterprise detection unchanged), `src/config/coachingHtml.ts` + `runtime.ts`, `src/CoachingApp.tsx` (coaching shell: mounts only the institute portal, no Quran/prayer app, no GPS or Islamic notifications, no Main App button), `build:coaching` script, per-edition PWA manifest and index.html head in vite config. Per-institute values come from build env: VITE_INSTITUTION_NAME_BN/EN, VITE_INSTITUTION_TAGLINE_BN/EN, VITE_BRAND_COLOR, VITE_DEFAULT_LANGUAGE. Verified: npm test 18/18 pass (12 new), `npm run lint` clean, standard/enterprise/coaching builds succeed; Standard and Enterprise index.html and manifest are byte-identical to the pre-change baseline (ignoring asset hashes); coaching output has no Tadabbur/Quran text in HTML or manifest.
- Known limits after P1: the coaching shell still uses the madrasa portal screens (Ustad/Principal/hifz wording, Quran lesson forms) until P1b/P2/P3; the coaching bundle still ships the Standard app code (to be split later); no deployment done.

---

Base: origin/Academy @ c786608.
Rules: `main` is never touched; this branch is not merged or deployed without the owner's explicit permission.

## Goal
Reuse the Academy (madrasa) platform so a new coaching center or school is created by replacing config + syllabus/content, not code.

## What is already reusable (found in code)
- Tenant model: `academies` table (name, code, brand_color, logo_url, room_slug) and `academy_id` on users, lessons, recitations, attendance, notifications, certificates, audio.
- Roles: student / ustad / principal / vartex_admin, approval workflow, contact-change workflow, audit logs.
- Live class (Jitsi rooms + attendance), notifications, certificates, roster CSV import, Google Drive archive.
- Per-tenant name, logo and accent colour already editable by the Principal.
- Standard / Enterprise build modes in Vite (a third "coaching" mode fits the same pattern).

## What is madrasa-specific (must be generalized)
1. Content model: `hifz_lessons` is hard-wired to Quran (`lesson_type` IN new_sabaq/sabqi/amukhta, `surah_id` 1..114, `from_ayah`/`to_ayah`). Needs a generic Subject > Chapter > Lesson model plus a lesson "kind" (video, audio, note/PDF, quiz, assignment).
2. Assessment: `hifz_recitations` / `hifz_review_marks` are audio-recitation review. Coaching needs quizzes, assignments, exams, marks, report cards.
3. Terminology hard-coded in UI (ustad, madrasa, hifz, sabaq...): ~1,000+ matches across `src/components/hifz/*`, `src/App.tsx`, `src/i18n/translations.ts`. Move to a terminology map.
4. Components named `Hifz*` (Student/Ustad/Principal/Founder views) mix generic panel logic with Quran logic; split into generic panel shell + pluggable content modules.
5. Quran/Qaida/Prayer/Qibla/Dua features belong to Standard edition; gate them with feature flags in coaching mode.
6. Prayer-time schedule (Fajr/Maghrib), Hijri date, Islamic branding assets: make optional.

## Proposed phases (each a small reviewable commit/PR into coaching-center)
P0  Inventory: list every hard-coded term/feature per file (read-only audit).
P1  `institution.config` (name, logo, colours, language, terminology map, feature flags) + `edition=coaching` build mode. UI labels read from it. Madrasa output must stay identical.
P2  Rename roles in the UI only (Ustad->Teacher, Principal->Admin); keep DB role values unchanged to avoid migration risk.
P3  Generic content tables (subjects, chapters, lessons, lesson_materials) + migration; Quran stays as one content pack.
P4  Coaching modules: batches and routine, assignments, quizzes/exams, marks and report cards, notice board, fee tracking (bKash/Nagad manual first).
P5  Content packs: seed/import (CSV/JSON) so a new institute is "config + syllabus file".
P6  Tenant provisioning script/page, staging test, then owner review.

## Owner decisions (2026-12-20)
- Deployment: separate deployment per institute (own subdomain, database, config).
- First target: admission coaching (university admission + O/A level).
- Backend: MySQL acceptable. Plan: P1-P2 keep SQLite untouched; add DB abstraction + MySQL support before new content tables (P3).
- Language: Bangla + English for the whole coaching UI.
- See docs/COACHING_CENTER_AUDIT.md for the P0 findings.

## Safety
- No cPanel deployment, no change to main, demo madrasa data untouched.
- Every phase verified by `npm test`, `npm run lint`, both existing builds before commit.
