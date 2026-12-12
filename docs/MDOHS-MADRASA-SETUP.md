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
The Academy branch contains a PHP/SQLite API and an API-backed MDOHS portal at `src/components/hifz/MdoHsAcademyPortal.tsx`. The Enterprise modal now routes `?academy=MDOHS-2026` to this portal; the legacy localStorage demo remains available only outside that MDOHS route. The portal uses authenticated server sessions and API endpoints for lesson assignment, recitation submission and review. The roster JSON remains setup reference data: it is not automatically provisioned as user accounts, and no passwords are stored in the repository.

## API implementation progress (2026-12-12)
The PHP API now has tenant-scoped persistence tables and authenticated routes for Hifz lessons and recitation review:
- `GET/POST /api/hifz/lessons` and `PATCH /api/hifz/lessons/{id}` for New Sabaq, Sabqi and Amukhta ranges and lesson status.
- `GET/POST /api/hifz/recitations` and `PATCH /api/hifz/recitations/{id}` for student submissions, Ustad review, score, review note and categorized ayah/word-position marks.
- Principal access is academy-scoped; Ustad access is limited to assigned students; Student access is limited to their own records. Writes require the session CSRF token.
- Audio attachment is optional in the recitation record; if supplied, it must be an audio file uploaded by that same student within the same academy.

These endpoints are now called by the MDOHS portal when the URL includes `?academy=MDOHS-2026`. This is a code-level integration; production-like browser E2E and live cPanel verification remain outstanding.

## Required release gates
1. Provision the Principal account through the API registration flow, approve it through the Vartex administrator approval endpoint, then register and approve Ustad/student accounts. Use unique email addresses and user-chosen passwords; do not use shared/default passwords. The academy must be approved before non-Principal registration.
2. Complete browser end-to-end tests for login, role isolation, Hifz lessons, recitation submissions and reviews. The portal is wired to the API but this browser E2E gate is not yet passed.
3. Verify account provisioning and assignment of each student to the correct Ustad; the roster template deliberately leaves these relationships blank.
4. Verify student WhatsApp links/contact display without treating those numbers as guardian contacts.
5. Test audio upload, remote Drive backup verification and 48-hour cleanup; permanent Quran/Dua/Azkar assets must never be deleted.
6. Browser-test private Jitsi rooms and real audio/video sessions.
7. Build and inspect the MDOHS-branded cPanel ZIP. Do not treat a CI artifact as a production release until browser E2E, account approval and live hosting requirements have been checked.

## Safety and deployment
- No passwords or default credentials are included.
- No cPanel deployment has been performed or authorized.
- Do not upload the generic Enterprise ZIP as the finished MDOHS trial application; the current front-end still has demo/localStorage behavior.
