# Coaching Center Edition — Refactor Plan (branch: coaching-center)

Status: PLAN ONLY. No application code changed. Base: origin/Academy @ 7534813.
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
