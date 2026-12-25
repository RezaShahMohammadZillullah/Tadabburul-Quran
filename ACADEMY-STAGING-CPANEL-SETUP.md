# Tadabburul Quran Academy — Staging Deployment

This package is built specifically for the staging application at:
`https://academy.vartexengg.com/academy-update/`

It is not the Live application package. Do not extract it into `/public_html/academy/` or overwrite Live files.

## Frontend and API paths
The build uses the base path `/academy-update/`. The Academy portal calls:
`/academy-update/api/router.php?route=...`
The PWA manifest and service worker are scoped to the staging directory, not the domain root.

## Private configuration and database isolation
Keep the existing Live private directory:
`/home/vartexengg/tadabbur-enterprise-private/`

Create one subfolder inside it:
`/home/vartexengg/tadabbur-enterprise-private/academy-update/`

Copy the existing private `config.php` into that subfolder. Do not paste its contents into chat or place it under `public_html`. The staging API loader requires this separate file and fails closed if it is absent or if `TADABBUR_ENTERPRISE_ENABLED` is not exactly `1`.

For the staging application, the API forcibly uses these isolated storage paths, regardless of inherited Live environment variables:
- Database and private application data: `/home/vartexengg/tadabbur-enterprise-private/academy-update/data/`
- Uploaded audio: `/home/vartexengg/tadabbur-enterprise-private/academy-update/audio/`

The staging API must never use the Live database path. Do not copy the V2 migration test database into the staging data directory; preserve the existing migration test folder and its files.

## Mandatory pre-deployment backup (cPanel File Manager only)
Do not start extraction until both backup copies exist and their sizes are non-zero.

1. In `/public_html/academy/`, if `academy-update/` already exists, use File Manager **Compress** to create a ZIP backup beside it, named `academy-update-predeploy-YYYYMMDD-HHMM.zip`. Keep the original folder untouched until the new package is verified. If no staging folder exists yet, record that this is a first install; rollback will leave the failed staging folder parked instead of restoring a prior folder.
2. In `/home/vartexengg/tadabbur-enterprise-private/`, if `academy-update/` already exists, compress that folder to `academy-update-private-predeploy-YYYYMMDD-HHMM.zip`. This private backup must include its config, database, and audio. Do not compress or replace the parent private directory or Live data.
3. Confirm both ZIP backups are visible in File Manager and have plausible non-zero sizes. Do not download, expose, or share private config contents.
4. Never overwrite, rename, compress for replacement, or delete `/public_html/academy/`, the Live private root, the Live database, or the migration-test folder.

## Upload steps
1. Keep the existing Live directory unchanged.
2. Create or use only `/public_html/academy/academy-update/` (the staging subfolder under the configured `academy.vartexengg.com` document root). Extract this package there. Allow replacement only within `academy-update`; never select or overwrite the parent `/public_html/academy/` Live application folder.
3. In the private directory above, create `academy-update/` if it does not exist and copy the existing private `config.php` into it. Do not copy the Live database into staging.
4. Ensure the copied config retains `TADABBUR_ENTERPRISE_ENABLED` set to `1`. The staging API overrides the staging data/audio paths itself. Keep all credentials private.
5. Set private directory permissions so the PHP account can read the config and create the `data` and `audio` directories. Do not make the private directory web-accessible.

## Verification before use
1. Open `https://academy.vartexengg.com/academy-update/` and confirm the page loads.
2. Open `https://academy.vartexengg.com/academy-update/api/router.php?route=health` and verify the Enterprise API responds.
3. Confirm the staging database appears only at `/home/vartexengg/tadabbur-enterprise-private/academy-update/data/academy.sqlite`.
4. Confirm the Live database timestamp and size remain unchanged.
5. Test login, student/guardian application, Principal approval, contact changes, and tenant isolation using test accounts only.

## Rollback / restore procedure (cPanel File Manager only)
Use this if the staging page or API fails after deployment. Do not attempt rollback by extracting anything into the Live parent folder.

1. In `public_html/academy/`, rename the current `academy-update` folder to `academy-update-failed-YYYYMMDD-HHMM`. Do not delete it; it may contain logs or data needed to diagnose the failure.
2. If a pre-deployment staging ZIP exists, create a fresh empty `academy-update` folder and extract `academy-update-predeploy-YYYYMMDD-HHMM.zip` into that folder. If this was a first install, leave the active `academy-update` path absent; keep the failed folder parked for diagnosis.
3. In the private root, rename the current `academy-update` folder to `academy-update-private-failed-YYYYMMDD-HHMM`. Do not delete it; it may contain staging database/audio created during testing.
4. If a private pre-deployment ZIP exists, create a fresh `academy-update` folder and extract `academy-update-private-predeploy-YYYYMMDD-HHMM.zip` into it. If this was a first install, leave the active private `academy-update` path absent. Never restore over the parent private root.
5. Re-open the existing Live Academy URL and confirm it still works. Check that its database timestamp and size are unchanged. Keep the failed folders and both backup ZIPs until staging is repaired and the restored state is confirmed.

## Rollback rehearsal covered by CI
The repository test suite simulates both an upgrade rollback (restoring the prior public and private staging folders) and a first-install rollback (parking failed folders and leaving no active staging paths). It verifies that pre-deployment file contents are restored exactly and that failed folders remain preserved. This is a filesystem rehearsal; it does not replace taking the actual cPanel backups above or testing the host's File Manager behavior.

Do not enter real student data until all checks pass. This package does not change cPanel files or databases by itself.
