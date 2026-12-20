# Coaching Center — P0 Audit (read-only, no code changed)

Base: origin/Academy @ c786608. Branch: coaching-center.
Decisions so far: separate deployment per institute; first target = admission coaching (university admission + O/A level); MySQL acceptable; UI must be Bangla + English.

## 1. Language (bn/en)
- Infrastructure exists: `LanguageCode = 'bn' | 'en'`, `TRANSLATIONS` in `src/i18n/translations.ts` (578 lines), language persisted in localStorage, default `bn`.
- Academy screens use a second, inline pattern: `tx(bn, en)` helper defined per file. Coverage is uneven:
  - MdoHsAcademyPortal: 164 tx() calls (well covered)
  - StudentCredentialsManager 52, AcademyAccountManagement 23 (covered)
  - HifzPrincipalView 15, HifzUstadView 9, HifzStudentView 8 vs 96-123 Bangla-literal lines each (largely NOT routed through tx; must verify which strings have an English version)
  - HifzAcademyDemo, HifzAcademyLiveWorkspace, HifzFounderView, CertificateManager, VartexAudioRoomModal: 0 tx()
- Action (P1): unify on one mechanism (dictionary keys per edition + terminology map) and make every coaching-visible string bilingual.

## 2. Edition switching
- `src/App.tsx:34` `IS_ENTERPRISE_EDITION = mode==='enterprise' || hostname==='academy.vartexengg.com'` — hostname is hard-coded.
- `package.json`: build:standard, build:enterprise only. Need `build:coaching` (mode `coaching`) and config-driven (not hostname-driven) detection.
- Enterprise gating also in `?edition=enterprise` query handling (App.tsx ~204).

## 3. Branding hard-coded
- `vite.config.ts` PWA manifest: name "Tadabburul Quran", Bangla description, shortcuts (Quran, Hifz...), theme colour #065F46, categories.
- `src/i18n/translations.ts` brandName/brandByline/tagline are Quran/Vartex strings.
- Vartex logo/"Powered by Vartex Engineering" footer present (keep as optional footer).
- Per-tenant name/logo/accent already stored in `academies` (brand_color, logo_url) and editable by Principal.

## 4. Domain terminology density (regex hits: ustad, madrasa, hifz, sabaq/sabqi/amukhta, quran, qaida, ayah, surah, recitation, prayer, Fajr/Maghrib; EN+BN)
Highest: HifzUstadView 478, HifzAcademyLiveWorkspace 426, hifzDemoData 350, HifzAcademyDemo 263, translations 263, MdoHsAcademyPortal 252, HifzPrincipalView 249, HifzStudentView 242, App 242, VartexAudioRoomModal 134. Total ~2,990 hits across audited files.
- Component names `Hifz*Panel`/`MdoHs*` encode madrasa semantics; generic panel logic (login, approvals, rosters, live class, notifications, certificates) is mixed with Quran lesson logic in the same files.
- `src/data/hifzDemoData.ts` (766 lines) is demo madrasa data; must stay untouched for the madrasa edition and be replaced by a coaching demo pack.

## 5. Backend (PHP + SQLite, `public/api/lib.php` 1165 lines, `index.php` 2744 lines)
- Tenant isolation exists (`academy_id` everywhere).
- `users.role` CHECK IN ('student','ustad','principal','vartex_admin') — keep DB values; rename in UI only.
- Content tables Quran-bound: `hifz_lessons` (lesson_type new_sabaq/sabqi/amukhta, surah_id 1..114, from/to_ayah), `hifz_recitations`, `hifz_review_marks`. `surah_id/from_ayah` referenced 6 times in index.php.
- SQLite-specific SQL in lib.php: 19 AUTOINCREMENT, 21 PRAGMA, 4 INSERT OR/ON CONFLICT (index.php 5), 35 CHECK(...), table-rebuild migrations (`*_expanded`, `users_email_optional`). Connection: `new PDO('sqlite:...')` at lib.php:339 (single place — good seam for a DB abstraction).
- Reusable as-is: approvals, contact-change workflow, audit_logs, live_sessions + attendance (Jitsi), notifications/push, certificates, audio_files + Drive archive, roster CSV import.

## 6. Features to gate OFF in coaching edition
Prayer times, Qibla, Hijri date, Quran reader, Qaida, Hifz peek/mask practice, Rabbana/Azkar/Asma-ul-Husna, Dua share cards, daily Islamic notifications, Fajr/Maghrib class schedule.

## 7. Coaching-specific modules missing (new work)
Courses and programs (University Admission, O Level, A Level), subjects/chapters, batches and routine, recorded + live classes, MCQ question bank and mock tests with auto-marking, assignments, results/rank/report cards, fee tracking (bKash/Nagad manual verification first), notice board, guardian role (optional).

## 8. Risks
- Changing shared components can regress the madrasa edition; every phase must keep `build:standard` and `build:enterprise` output equivalent and pass `npm test`, `npm run lint`.
- Tests are minimal (1 test file: voiceCommandParser). Add smoke tests for the config layer before refactoring.
- MySQL migration touches schema creation and several queries; do behind a DB abstraction and keep SQLite working.
