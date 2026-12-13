# Academy Portal — Demo Feature Parity Checklist

Source of truth for the existing Demo UI: `src/components/hifz/HifzAcademyDemo.tsx` and its Student, Ustad, Principal, Founder and audio-room child views.

This checklist prevents the Academy Portal from being called feature-complete until every Demo capability is either ported to tenant-scoped server data or explicitly approved for retirement.

## Already represented in the Academy Portal

- [x] Authenticated Principal, Ustad and Student roles with server-side academy scoping.
- [x] Principal approval and academy user management flows.
- [x] Student roster with Roll No, level and assigned Ustad editing.
- [x] Assigned Hifz lesson creation (New Sabaq, Sabqi, Amukhta; Surah and Ayah range).
- [x] Student recitation submission with optional audio and notes.
- [x] Ustad review with score, note, category, Ayah and word-position marks.
- [x] Ustad browser notification for new submissions while the portal remains open and notification permission is granted.
- [x] Jitsi audio-only room with Ustad mute-all command when host permissions permit.
- [x] WhatsApp Group Voice Call link and student self-report attendance.
- [x] Central attendance register, Ustad verification and join/leave event history.
- [x] Daily Fajr/Maghrib sessions and 48-hour class-recording upload.

## Still to port or verify against the Demo

- [x] Student dashboard progress summary, assigned lesson history and review feedback presentation.
- [x] Tenant-scoped persistent Student notification inbox, read/dismiss action, and PWA notification click deep-link.
- [ ] Ustad's complete batch dashboard and richer per-student speaking/hand-raise states. (Individual Jitsi mute and student progress overview are implemented.)
- [x] Server-backed live-pass completion with score, review note, current lesson completion, and next Sabaq assignment. (Active reciter selection is not yet equivalent to Demo.)
- [x] Ustad reminders to assigned students; Principal notices to students and Ustads. Group/bulk delivery remains pending.
- [ ] Principal's complete student add/edit/release workflow and Ustad administration. (Student Roll/level/Ustad editing, approval, and release APIs exist; add/edit UX and Ustad management need parity review.)
- [ ] Principal/Founder full storage settings and retention controls. (Principal storage metrics and Google Drive connection/status UI are implemented; configurable retention and Founder storage administration remain pending.)
- [x] Vartex Admin global academy/user/audio-storage summary without exposing tenant recitation content. Advanced feature flags and full Founder controls remain pending.
- [ ] Demo's presentation mode, theme switching and all responsive navigation states.
- [ ] Any remaining Demo audio-room moderation, monitoring, history and reporting actions.
- [ ] Full browser end-to-end test of each role and workflow using isolated academy data; PHP API smoke coverage is expanded.

## Rules for completion

1. Inspect the Demo implementation and map each visible action to its server-backed Academy equivalent.
2. Never copy the 35 Demo students, Demo submissions, or Demo notifications into a real academy tenant.
3. Every read/write must be authorized server-side and scoped to the authenticated academy and role.
4. Replace localStorage-only Demo persistence with API/database persistence where the feature represents real Academy records.
5. Keep the root Demo and its current dataset working unchanged.
6. Mark this checklist complete only after tests cover every feature and the Demo remains regression-free.
