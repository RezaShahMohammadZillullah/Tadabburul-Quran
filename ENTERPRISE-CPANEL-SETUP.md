# Tadabburul Quran Enterprise — cPanel Deployment Package

This ZIP contains the Enterprise React/PWA build, PHP API, SQLite database bootstrap, Google Drive integration code, and the server-side audio cleanup script.

## Important deployment separation
- This package is for a separate Enterprise subdomain or directory, not the existing Standard production site.
- Do not overwrite the Standard edition.
- Do not upload until you have configured the PHP environment variables below and verified the target PHP version/extensions.
- The API is disabled unless `TADABBUR_ENTERPRISE_ENABLED=1`.

## Server requirements
- PHP 8.2+ (CI tested on PHP 8.3)
- PDO SQLite / pdo_sqlite
- SQLite3
- PHP cURL, OpenSSL and Fileinfo
- Apache/LiteSpeed with `mod_rewrite` and `mod_headers` (or equivalent rules)
- HTTPS enabled
- A writable private data directory OUTSIDE the public document root

## Configure private storage and secrets
1. Create a private directory outside `public_html`, for example:
   `/home/CPANEL_USER/tadabbur-enterprise-private`
2. Set directory permissions so the PHP process can read/write it, without making it publicly accessible.
3. Generate independent random values for:
   - `TADABBUR_ADMIN_BOOTSTRAP_KEY` (at least 32 random bytes)
   - `TADABBUR_AUDIT_SALT` (at least 32 random bytes)
   - `TADABBUR_ENCRYPTION_KEY` (base64 encoding of exactly 32 random bytes)
4. Configure the following environment variables using the hosting provider's PHP-FPM/cPanel environment configuration, or add the corresponding `SetEnv` directives to the Enterprise document-root `.htaccess` if the host supports them:

```apache
SetEnv TADABBUR_ENTERPRISE_ENABLED 1
SetEnv TADABBUR_DATA_DIR /home/CPANEL_USER/tadabbur-enterprise-private
SetEnv TADABBUR_ADMIN_BOOTSTRAP_KEY REPLACE_WITH_LONG_RANDOM_SECRET
SetEnv TADABBUR_AUDIT_SALT REPLACE_WITH_DIFFERENT_RANDOM_SECRET
SetEnv TADABBUR_ENCRYPTION_KEY REPLACE_WITH_BASE64_32_BYTE_KEY
```

Never place these secrets in frontend JavaScript, HTML, a public JSON file, GitHub, or a publicly accessible folder.

## Google Drive backup (optional)
The API includes Google Drive OAuth and remote-file verification. Configure:
- `GOOGLE_DRIVE_CLIENT_ID`
- `GOOGLE_DRIVE_CLIENT_SECRET`
- `GOOGLE_DRIVE_REDIRECT_URI` (the exact callback URL configured in Google Cloud Console)
- `TADABBUR_ENCRYPTION_KEY` (base64-encoded 32-byte key)

Use an OAuth consent configuration appropriate for your institution. The API encrypts refresh tokens with AES-256-GCM and verifies the uploaded file's ID, size, parent folder and metadata before considering the backup complete. Real Google OAuth credentials and a real Drive account are not included or tested by this package.

## Jitsi (optional)
For JWT-protected rooms, configure:
- `JITSI_DOMAIN`
- `JITSI_APP_ID`
- `JITSI_APP_SECRET`

A public Jitsi room without a JWT-enabled server is not equivalent to a private, authenticated Madrasa room.

## Daily class schedule and audio retention cron
Configure cPanel Cron Jobs to generate the next eight days of daily classes once per day, and to clean expired audio files hourly:

```bash
# Daily, shortly after midnight
/usr/local/bin/php /home/CPANEL_USER/ENTERPRISE_DOCUMENT_ROOT/scripts/generate_live_classes.php

# Hourly audio cleanup
/usr/local/bin/php /home/CPANEL_USER/ENTERPRISE_DOCUMENT_ROOT/scripts/cleanup_academy_audio.php
```

Adjust the PHP binary and absolute paths to match the hosting account. The schedule generator uses each academy’s saved latitude, longitude, timezone, and prayer calculation method; it requires outbound HTTPS/cURL access to Aladhan. The cleanup script defers deletion when a requested backup is pending or failed. Test this behavior with disposable test audio before enabling production cleanup. Permanent Quran, Dua and Azkar assets must never be registered as academy-created audio.

## Initial Vartex Admin bootstrap
The first Vartex Admin is created through the protected API bootstrap endpoint using the server-only `TADABBUR_ADMIN_BOOTSTRAP_KEY`. Keep that key private and remove/rotate it after the initial bootstrap if the operational process permits. Principal registration remains pending until Vartex Admin approval; Student and Ustad registrations remain pending until Principal approval.

## Post-upload checks
1. Confirm `https://YOUR-ENTERPRISE-HOST/api/health` returns the Enterprise API service response.
2. Confirm `https://YOUR-ENTERPRISE-HOST/api/auth/me` returns unauthenticated status before login.
3. Confirm direct access to the private data directory is impossible.
4. Confirm API requests require CSRF and session authentication.
5. Run the PHP API smoke test against a staging copy before real admissions.
6. Do not enable public registrations or real student data until Vartex Admin bootstrap and approval workflows are tested.

This package is a staging/deployment bundle, not a completed commercial release. Frontend-to-API Hifz workflow integration, real Drive credentials, Jitsi JWT server configuration, and browser end-to-end tests remain release gates.

## cPanel fallback: private PHP configuration file (when Environment Variables are unavailable)

The API also loads server settings from a PHP file outside the document root. This avoids Passenger and does not expose secrets to browser code.

1. Create this file in the account-private directory:
   `/home/CPANEL_USER/tadabbur-enterprise-private/config.php`
2. Set file permissions to `0600` (directory remains `0700`).
3. Use this PHP array format; replace every placeholder locally. Do not commit the real file to GitHub or upload it under `public_html`.

```php
<?php
return [
    'TADABBUR_ENTERPRISE_ENABLED' => '1',
    'TADABBUR_DATA_DIR' => '/home/CPANEL_USER/tadabbur-enterprise-private',
    'TADABBUR_ADMIN_BOOTSTRAP_KEY' => 'PASTE_A_LONG_RANDOM_SECRET_HERE',
    'TADABBUR_AUDIT_SALT' => 'PASTE_A_DIFFERENT_LONG_RANDOM_SECRET_HERE',
    'TADABBUR_ENCRYPTION_KEY' => 'PASTE_BASE64_32_BYTE_KEY_HERE',
];
```

The Academy API loads this file automatically from the account home directory before reading configuration. Existing PHP-FPM environment values take precedence. Only the documented server-side keys are accepted. Keep the bootstrap key private and rotate/remove it after the first Vartex Admin account is created, following the bootstrap procedure.

For this hosting account, the expected absolute path is:
`/home/vartexengg/tadabbur-enterprise-private/config.php`

The private directory and config file must remain outside `public_html`. Never share the contents of this file in chat, screenshots, support tickets, or GitHub.

