# Live Audio Classes — Approved Implementation Plan

Status: approved scope / implementation notes
Target branch: Academy
Production branch: main must not be changed.

## Product decisions

- Classes are audio-only for the current phase. Do not enable camera/video UI or request camera permission.
- Offer two join methods for each scheduled class:
  1. Jitsi as the primary in-browser audio room.
  2. WhatsApp Group Voice Call as an alternative.
- A Ustad starts a WhatsApp call from the WhatsApp app. The Academy portal cannot originate, control, or detect WhatsApp Group Calls through a normal web link. The Ustad opens the academy's configured group link and starts the voice call; students join through WhatsApp call notifications or the group call interface.
- If Jitsi is unavailable, the Ustad can direct students to the WhatsApp option.
- Class audio recordings, when available, are retained for 48 hours and then deleted automatically.
- For WhatsApp classes, recording is optional and conditional: the Ustad may record using a device/app feature where lawful and supported, then upload the resulting audio to the Academy. Do not promise automatic WhatsApp call recording.
- The current Vartex cPanel account is the initial web/API and temporary audio-storage host. Design configuration so the storage and recording service can be moved to a separate server later.
- Keep future video support possible, but do not implement or activate it now.

## Roles and tenant isolation

- Vartex Admin: global feature/configuration control.
- Principal: creates/schedules classes for their own academy, configures that academy's WhatsApp group link, assigns a Ustad, and reviews available recordings.
- Ustad: sees assigned classes, starts the Jitsi room or opens WhatsApp group, and may upload a class recording.
- Student: sees only classes assigned to their academy and permitted class roster; joins through the selected method.
- Every database query and API action must be scoped server-side to the authenticated user's academy. A client-supplied academy code is context only, never authorization.
- Only assigned Ustad/Principal and eligible students may access a class. Vartex Admin may inspect configuration globally.

## Jitsi constraints

- Use audio-only configuration (camera disabled, video muted/disabled) in the embedded client.
- Do not expose Jitsi signing secrets in frontend code.
- If the chosen Jitsi deployment requires JWT, issue short-lived room-scoped tokens server-side. Public meet.jit.si must not be treated as a private, access-controlled institutional service without verifying its current authentication/hosting policy.
- Jitsi recording is not provided by a basic shared cPanel PHP host. Automated Jitsi recording requires a separate compatible recorder such as Jibri or a managed recording provider. Until that exists, do not display a false "recording available" status.

## WhatsApp constraints

- Store a WhatsApp group invite URL per academy or per class, with access restricted to authorized academy members.
- The portal's "Start WhatsApp Class" action opens the configured WhatsApp group link for the Ustad. It does not start the call automatically.
- Student "Join WhatsApp Class" opens WhatsApp; students join the active Group Voice Call in WhatsApp.
- The Ustad is responsible for initiating the call from WhatsApp.
- WhatsApp call audio is not automatically captured by the Academy. An uploaded recording is a separate, optional Ustad action.

## Recording lifecycle

- Reuse the existing private audio-file storage and expiry mechanism where suitable; current source already has an `audio_files.expires_at` field and a 48-hour retention note for uploaded recitation audio.
- Class recordings must be tagged with academy and class IDs, uploader, MIME type, size, created time, and expiry time.
- Store audio outside the public web root; serve only through authenticated, academy-scoped API routes.
- Set expiry to upload/recording completion time + 48 hours.
- Add/verify a cPanel Cron Job that runs a cleanup endpoint/script at least hourly. It must delete expired physical files and mark/remove corresponding metadata safely. It must be idempotent and log failures. Do not rely on a browser being open to trigger deletion.
- Do not delete active student recitation audio sooner than the existing policy or alter unrelated audio records.
- Confirm actual cPanel storage quota, upload limits, PHP execution limits, and Cron availability before enabling uploads for full-length class recordings.

## cPanel first, migration-ready

- Keep PHP API and SQLite/database configuration compatible with the existing cPanel deployment.
- Keep storage root, maximum upload size, and recording retention configurable through private server-side configuration/environment variables.
- Do not put secrets, database files, uploaded audio, or private configuration in the public document root or Git.
- Do not overwrite the live database, private configuration, or existing API shutdown/error handler during deployment.
- A later dedicated server migration should move the API, database, private audio storage, cron cleanup, and (if selected) Jitsi/Jibri recording service as a coordinated migration.

## Implementation sequence

1. Add tenant-scoped class scheduling and class roster/assignment data model.
2. Add Principal class creation and Ustad assignment UI.
3. Add audio-only Jitsi join flow with server-side authorization and short-lived room credentials where supported.
4. Add academy/class WhatsApp group configuration and role-specific Start/Join links.
5. Add class recording upload using the existing private audio store, with a strict 48-hour expiry.
6. Verify/enable cPanel cron cleanup and provide the exact cron command after confirming the live deployment paths.
7. Test tenant isolation, role permissions, audio-only behavior, upload/download authorization, expiry cleanup, and WhatsApp fallback before deployment.

## Explicitly not included in this phase

- Video classes or camera access.
- Automatic recording of WhatsApp calls.
- Jitsi server-side recording on shared cPanel.
- A separate paid server or managed recording subscription.
- Any change to production main branch or live cPanel files without the user's manual deployment approval.


## Daily timetable, attendance, and missed-study workflow (approved 2026-12-13)

### Two daily live classes

- Schedule exactly two regular audio classes each day:
  - Fajr class starts approximately 90 minutes after the local Fajr waqt begins.
  - Maghrib class starts 45 minutes after the local Maghrib waqt begins.
- Each class is scheduled for 60 minutes.
- Calculate start times from the academy's configured prayer-time location, timezone, and prayer-time calculation settings; do not hard-code fixed clock times because prayer times change daily. Allow an authorized Principal/Vartex Admin to configure academy location/settings and provide a manual date-specific override for exceptional cases.
- Show scheduled times to Principal, Ustad, and students in the academy's local timezone, with advance reminders where notifications are enabled.

### Attendance

- Record attendance when a student actually joins a scheduled live class through either supported route (Jitsi or the WhatsApp attendance workflow).
- Attendance records must include academy, class/session, student, join time, attendance source, and (where available) leave time/duration.
- Prevent duplicate attendance for the same student/session. Do not mark absent students present merely because a class was scheduled or a WhatsApp link was opened.
- WhatsApp limitation: the Academy cannot reliably read WhatsApp Group Call participant events through a normal group invite link. Therefore WhatsApp attendance needs an explicit, auditable check-in mechanism in the Academy portal controlled by the Ustad (for example, Ustad confirms the students present in the live call). Do not falsely claim automatic WhatsApp participant detection.

### Missed live class / assigned-study submission

- Students who cannot attend may complete the study assigned to them and submit it later to their assigned Ustad.
- Preserve the existing assigned-study workflow (lesson type, Surah, Ayah range, optional audio and notes) and extend it so a missed live class does not block a later submission.
- Make the submission available in the assigned Ustad's Academy dashboard and send a device notification when supported and permission has been granted (PWA/Web Push). Keep the submission in the dashboard even if push notification is unavailable or denied.
- Show submission status and timestamps to the student and assigned Ustad. Enforce academy and student/Ustad assignment authorization server-side.

### Existing Demo feature parity

- The root Demo at the domain root, including its 35-student demonstration dataset, must remain available and separate from all academy tenant data.
- Carry forward all existing Demo class features and user workflows into the academy experience, adapting them to authenticated, academy-scoped server data. Do not remove or regress existing Demo capabilities.
- Keep the academy-code link for MDOHS-2026 and future academy-code links isolated from the root Demo and from one another.
- Before declaring parity complete, inventory the actual Demo UI and workflows and create a feature-by-feature checklist; do not assume a feature exists based only on this specification. Demo records must not be copied into real academy tenants.

### Revised implementation sequence

1. Inventory the root Demo's complete feature set and record a parity checklist.
2. Add tenant-scoped daily session scheduling driven by configured Fajr/Maghrib prayer times, with 90-minute and 45-minute offsets and 60-minute duration.
3. Add attendance capture for Jitsi joins and an Ustad-confirmed WhatsApp attendance workflow.
4. Connect missed-session assigned-study submissions to the student's assigned Ustad, including optional audio/notes and device notification.
5. Complete Jitsi audio-only and WhatsApp fallback join flows.
6. Apply the 48-hour class-recording retention and verified cPanel Cron cleanup.
7. Test tenant isolation, attendance correctness, schedule calculations across changing prayer times, missed-study submission, notification fallback, and Demo feature parity before deployment.


## Unified central attendance register with WhatsApp student self-report (approved 2026-12-13)

### One central register

- Maintain one authoritative attendance register per academy and scheduled session.
- Both Jitsi attendance events and WhatsApp attendance reports feed into this central register; do not maintain disconnected attendance books.
- Each entry includes academy, session/date, student user ID, student roll number, student name, source (Jitsi or WhatsApp), report/join timestamp, leave timestamp/duration when available, verification status, and verifier/audit timestamps.
- Enforce one effective attendance entry per student per session. Repeated check-ins or reconnects update/append event history without creating duplicate attendance rows.
- Principal and authorized Ustad can view/export attendance for their academy; students can view only their own attendance. Enforce all permissions server-side.

### Jitsi source

- Capture authenticated Jitsi room join/leave events through a trusted server-side integration/webhook or an appropriately secured meeting integration.
- Match the authenticated Academy student identity to the room participant; do not trust a client-supplied display name as proof of identity.
- Automatically update the central register with attendance source Jitsi, join/leave times, and duration where reliable event data is available.
- If the selected Jitsi deployment cannot provide trusted participant events, label the event as unverified and do not claim fully automatic verified attendance.

### WhatsApp student self-report

- Add a separate WhatsApp attendance check-in feature inside the Academy portal, alongside the WhatsApp Group link/call instructions. This is an Academy feature, not a feature embedded inside WhatsApp itself.
- Student joins the WhatsApp Group Voice Call, returns to the Academy portal, and presses a session-specific "I am Present / আমি উপস্থিত" button.
- The button is available only to an authenticated student enrolled in that academy and eligible for that scheduled session, and only during a configured attendance window.
- Submit the self-report to the central attendance register with source WhatsApp, server timestamp, student identity/roll, session ID, and status "self-reported / pending verification".
- Ustad can review the WhatsApp attendance list and confirm or reject entries based on the live call roster/voice interaction. Store who verified it and when. The Principal can review the register and audit trail.
- Clearly distinguish "Self-reported" from "Verified present". Do not represent a student's self-report as automatic proof that WhatsApp detected the student in the call: WhatsApp Group Call participant data is not automatically available to this web portal.
- Prevent duplicate check-ins and allow an authorized Ustad to correct an entry with an audit reason; never silently overwrite the original self-report event.

### Central register behavior

- Jitsi trusted join events update attendance automatically.
- WhatsApp student self-reports enter the same register as pending verification and become verified only after Ustad confirmation (or another explicitly configured verification rule).
- If a student tries Jitsi and later switches to WhatsApp, merge the source events into the same student/session attendance record and retain the source history.
- Apply the academy's attendance policy to calculate present/late/partial/absent from verified attendance and configurable minimum participation duration. Do not infer attendance solely from a link click.
- Include attendance in daily class reports and student history, searchable by date, class, Ustad, student name, and roll number.



## Code implementation progress (2026-12-13)

### Implemented on the Academy branch

- Additive SQLite schema for academy live settings, prayer-time cache, scheduled sessions, central attendance, and attendance event history.
- Daily Fajr and Maghrib session generation using academy latitude/longitude, timezone, and Aladhan prayer-time calculation response; Fajr +90 minutes, Maghrib +45 minutes, each 60 minutes. Sessions are generated when the authenticated Academy portal requests the schedule.
- Principal can configure academy location/timezone/prayer calculation method and WhatsApp group invite link, and assign an approved Ustad to each session.
- Audio-only Jitsi iframe flow, with camera/video controls omitted from the visible toolbar. The browser's Jitsi conference-joined/left events submit attendance events to the authenticated API.
- Academy WhatsApp group link, Ustad group-opening/start-call instructions, student group-opening and self-report check-in.
- Unified central register with one row per student/session, source tracking, self-report pending status, Ustad verification/rejection, and Jitsi join/leave duration events.
- Optional Ustad/Principal class-audio upload linked to a session; the existing audio expiry mechanism assigns a 48-hour expiry. Students can access a class recording only after their attendance is verified.
- Existing assigned Hifz lesson submission remains available; Ustad portal polls for new submissions and can show browser device notifications while the portal is open and Notification permission is granted.
- Existing audio cleanup script continues to process expired audio files.

### Deployment / provider configuration still required

- Configure a Jitsi host with enforced authentication/JWT using private server-side JITSI_APP_ID and JITSI_APP_SECRET. Without this, the generated room name is hard to guess but the public Jitsi host itself does not enforce Academy membership.
- The current Jitsi browser event is a client-reported event, not a signed server-side Jitsi webhook. It automatically enters the central register as pending; it must not be described as cryptographically verified attendance until a trusted Jitsi webhook/provider integration is configured.
- Background Web Push when the browser/PWA is closed is not implemented; current device notification works only while the Ustad portal is open. VAPID keys and a server-side Web Push sender are required for closed-app push.
- WhatsApp calls cannot be recorded automatically by the Academy. Ustad must record locally where supported/lawful and upload the audio manually.
- Configure cPanel Cron to run scripts/cleanup_academy_audio.php at least hourly. A GitHub code change cannot create the user's cPanel Cron Job.
- Prayer-based schedule generation requires outbound HTTPS/cURL access from PHP to Aladhan. Academy location, timezone, and calculation method should be confirmed before live use.
- Full Demo feature parity is not complete. The root Demo remains separate; its full UI/workflow inventory (student/ustad/principal/founder views, room controls, notifications, review marks, storage settings, presentation/theme features, etc.) still needs to be mapped and ported to authenticated tenant data without copying demo records.
- No changes have been deployed to cPanel or production main. Do not upload this development branch directly until remaining integrations and parity work are completed and reviewed.


### Additional demo-derived controls now added

- Principal can edit student Roll No, level, and assigned Ustad in the tenant-scoped Student Register.
- Ustad can mute all participants in the Jitsi room when the configured Jitsi host grants moderator permissions.
- Ustad recitation review now supports category, Ayah number, word position, and correction note marks.
- Added `scripts/generate_live_classes.php` for cPanel CLI Cron. It ensures the next eight days of Fajr/Maghrib sessions for approved academies using each academy's timezone.
- Recommended cPanel Cron entries after deployment: run `generate_live_classes.php` once daily and `cleanup_academy_audio.php` hourly. Exact absolute paths depend on the actual cPanel account and must be entered by the account owner.


## Follow-up implementation update (2026-12-13)

### Additional Academy code now added

- Tenant-scoped notification inbox in SQLite, with Principal notices to Students/Ustads and Ustad reminders restricted to assigned Students; recipients can mark messages as read.
- Student Hifz progress API and dashboard: lesson totals, completed/active lessons, submission/review counts, average score and recent Ustad feedback.
- Principal/Ustad Hifz overview table scoped to the authenticated Academy and assigned Ustad roster.
- Principal storage summary (active audio file count/size, 48-hour retention policy, Google Drive connection status) and Google Drive OAuth connect action.
- Vartex Admin global overview (academy count, approved academy count, user count and active audio storage only; no recitation content).
- Server-backed Live Pass completion: creates a reviewed recitation record, completes the current active lesson, and assigns the next Sabaq in one database transaction.
- Jitsi Ustad panel includes individual participant mute controls and mute-all; actual moderator permission is enforced by the configured Jitsi host.
- Web Push subscriptions are saved per user and academy. The Enterprise package includes the PHP Web Push library and notification sending helper; VAPID public/private/subject values must be generated and placed in the private server configuration. The service-worker extension displays received Academy push notices.
- Signed Jitsi server webhook endpoint: verifies HMAC-SHA256 signature, validates session/academy/student mapping and event time, rejects duplicate provider event IDs, and records join/leave duration. JWT identity claims include Academy user ID and academy ID. Client-only attendance remains pending if no trusted webhook secret/adapter is configured.

### Still external/configuration dependent

- A trusted Jitsi webhook adapter/provider must send normalized participant events to `/api/webhooks/jitsi` using the exact HMAC contract in `ENTERPRISE-CPANEL-SETUP.md`. Merely setting a secret without a functioning trusted adapter does not create server attendance events.
- VAPID keys must be generated and stored in the private configuration. Push subscriptions can be saved before keys exist, but closed-app delivery only works after VAPID is configured and browser permission is granted.
- Google Drive OAuth credentials and a real Academy-owned Drive account must be configured and tested.
- Full Demo parity remains incomplete: active-reciter selection, hand-raise/speaking-state workflow, group/bulk reminders, full Founder controls/feature flags, presentation/theme parity and browser end-to-end tests remain release gates.
- No changes are deployed to cPanel or production `main`.
