# MDOHS Hifz Academy — Trial Setup

**Target branch:** `Academy`  
**Tenant code:** `MDOHS-2026`  
**Configuration:** `public/config/mdo-hs-madrasa.template.json`  
**State:** roster entered as trial setup data; not yet provisioned as authenticated accounts or connected to the live Hifz UI/database.

## Confirmed roster

### Principal
- Mr Aminur Rashid — separate Principal role.

### Ustads
1. Md Hamidul Islam
2. Alfaz Udding Ahmed
3. Md Al Amin

### Students
| Student | Level | WhatsApp |
|---|---|---|
| Sabbir | Primary | 01303238290 |
| Sohel Rana | Mid | 01913410068 |
| Md. Iqbal Khalil | Pro | 01712676989 |
| Md. Shawn mia | Primary | 01787254606 |
| Md. Tanvir | Mid | 01722701409 |
| Amadul | Mid | 01854224595 |

Student WhatsApp numbers are not treated as guardian phone numbers. No guardian details, personal login phone numbers, email addresses, roll numbers, admission dates or Ustad-to-student allocations were supplied, so those fields remain blank/unassigned.

## Hifz lesson workflow
- **New Sabaq:** the new memorization portion assigned by the Ustad.
- **Sabqi:** recent memorized portions to be repeated daily.
- **Amukhta:** older memorized portions for rotating revision.
- The Ustad/Principal must be able to set the portion separately for each student. No fixed page or ayah quantity is assumed.

## Current implementation findings
The Academy branch contains a PHP/SQLite API and role-specific Hifz views. However, `src/components/hifz/HifzAcademyDemo.tsx` still initializes demo data from `DEMO_STUDENTS`/`DEMO_USTADS` and persists demo state in browser `localStorage`. The Principal view also uses hard-coded demo Ustad data. This means the current interface is not yet a genuine multi-user, multi-device academy application. The roster JSON is configuration data only and is not automatically provisioned into the API database.

## API implementation progress (2026-12-12)
The PHP API now has tenant-scoped persistence tables and authenticated routes for Hifz lessons and recitation review:
- `GET/POST /api/hifz/lessons` and `PATCH /api/hifz/lessons/{id}` for New Sabaq, Sabqi and Amukhta ranges and lesson status.
- `GET/POST /api/hifz/recitations` and `PATCH /api/hifz/recitations/{id}` for student submissions, Ustad review, score, review note and categorized ayah/word-position marks.
- Principal access is academy-scoped; Ustad access is limited to assigned students; Student access is limited to their own records. Writes require the session CSRF token.
- Audio attachment is optional in the recitation record; if supplied, it must be an audio file uploaded by that same student within the same academy.

These endpoints have been added to the Academy branch, but do not yet prove the user interface is connected. The existing Hifz UI still uses demo/localStorage state.

## Required release gates
1. Add a secure one-time MDOHS provisioning/invitation flow that creates the confirmed Principal, Ustads and students without hardcoded passwords; verify the tenant activation process.
2. Connect Principal, Ustad and Student views to the PHP API and remove demo role switching/localStorage persistence for the deployed academy.
3. Add end-to-end browser tests for Hifz lessons, recitation submissions, reviews and tenant/role isolation.
4. Verify student WhatsApp links/contact display without treating those numbers as guardian contacts.
5. Test audio upload, remote Drive backup verification and 48-hour cleanup; permanent Quran/Dua/Azkar assets must never be deleted.
6. Browser-test private Jitsi rooms and real audio/video sessions.
7. Build a MDOHS-branded cPanel ZIP and inspect its contents after all preceding release gates pass.

## Safety and deployment
- No passwords or default credentials are included.
- No cPanel deployment has been performed or authorized.
- Do not upload the generic Enterprise ZIP as the finished MDOHS trial application; the current front-end still has demo/localStorage behavior.
