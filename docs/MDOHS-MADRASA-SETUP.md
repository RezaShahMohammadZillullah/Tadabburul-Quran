# MDOHS Madrasa — Academy Setup Template

**Target branch:** `Academy`  
**Template:** `public/config/mdo-hs-madrasa.template.json`  
**State:** configuration template only; not yet connected to the live Hifz UI or provisioned in SQLite.

## What has been prepared
- One Principal profile slot.
- Three Ustad profile slots.
- Six Student profile slots.
- Blank fields for names, phone/email, guardian contact, roll, level, admission date, Ustad assignment and lesson ranges (New Sabaq, Sabaki, Amukhta).
- Proposed audio policy: 48-hour retention, remote backup verification before deletion, private Jitsi rooms.

## Important implementation findings
The uploaded trial ZIP is a static PWA. Its form fields are not a production multi-user backend. The Academy branch has a separate PHP/SQLite API and richer server-side profile fields, but `src/components/hifz/HifzAcademyDemo.tsx` still loads and saves its demo state using browser `localStorage`. The principal UI also reads Ustad rows from the hard-coded `DEMO_USTADS` collection. Therefore, copying the trial ZIP's minified bundle or simply filling this JSON would not make MDOHS multi-device or secure.

## Field mapping for the API-backed implementation
| Template field | Intended server record |
|---|---|
| Tenant name/code | `academies.name/code` |
| Principal identity/contact | `users` with role `principal` |
| Ustad name/contact/specialty | `users` + `ustad_profiles` |
| Student name/contact/roll/level | `users` + `student_profiles` |
| Guardian name/phone | `student_profiles.guardian_name/guardian_phone` |
| Admission/release dates | `student_profiles.admitted_at/released_at` |
| Ustad assignment | `student_profiles.ustad_user_id` |
| New Sabaq/Sabaki/Amukhta ranges | Academy lesson-assignment records/API (must be persisted server-side; do not leave in localStorage) |
| Audio retention/backup | audio file metadata + verified Drive backup + cleanup job |

## Release gates before MDOHS student use
1. Provision the tenant through the authenticated admin/bootstrap flow; do not insert this JSON as a trusted user record.
2. Create Principal/Ustad accounts with server-generated credentials or invitation/reset flow; never store passwords in this template.
3. Connect the Hifz UI to authenticated API endpoints; remove demo-role switching from production.
4. Persist lesson assignments, submissions, review state and audit history server-side.
5. Verify tenant isolation and role permissions for every read/write endpoint.
6. Test real audio upload, remote backup verification and 48-hour cleanup; permanent Quran/Dua/Azkar assets must remain excluded.
7. Browser-test Jitsi room authorization and actual audio/video before release.

## Explicitly not done
No MDOHS personal data has been invented. No account has been created, no cPanel deployment has occurred, and no production readiness is claimed by adding this template.
