# MDOHS Hifz Academy — cPanel Trial Package

This package contains the Enterprise PWA, PHP/SQLite API, MDOHS tenant configuration template and hourly audio-retention cleanup script.

## Upload
1. Use a dedicated subdomain or cPanel document root, separate from the Tadabburul Quran Standard production website.
2. Upload the ZIP contents directly into that document root (do not create an extra nested folder).
3. Follow `ENTERPRISE-CPANEL-SETUP.md` to configure PHP 8.2+, PDO SQLite, HTTPS, private storage outside public_html, and the server-only environment variables.
4. Configure the hourly cleanup cron job described in the setup guide.

## MDOHS portal
After the Enterprise API is enabled and the academy tenant is approved, open:

`https://YOUR-ACADEMY-HOST/?academy=MDOHS-2026`

The portal uses authenticated API sessions; it does not expose the old localStorage demo role switch. Principal/Ustad/Student data is tenant-scoped. Ustads can assign New Sabaq, Sabqi and Amukhta portions. Students can submit an optional audio file and notes. Ustads/Principal can review submissions and play uploaded audio while it remains retained.

## Account provisioning
No passwords or default accounts are embedded in this package. The MDOHS roster file is a configuration template, not an account database import. The first Vartex Admin must be securely bootstrapped using the server-only key; the Principal account must be registered and approved; then Ustads and Students must register and be approved. Do not share the bootstrap key or passwords in WhatsApp groups or public files. The confirmed names and student WhatsApp numbers are in `config/mdo-hs-madrasa.template.json`; student WhatsApp is not a login credential or guardian contact.

## Important trial limitations
- Google Drive OAuth and Jitsi JWT remain optional external integrations and require real institution-controlled credentials/configuration before those features can be treated as active.
- Audio is stored under the private data directory and is subject to the 48-hour retention policy. Configure and test remote backup before relying on backup-before-deletion.
- Test with disposable accounts and audio first. Do not use this trial package as a production student-record system until the account onboarding and browser tests are completed.
