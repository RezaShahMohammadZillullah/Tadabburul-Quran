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

## Upload steps
1. In cPanel File Manager, keep the existing Live directory unchanged.
2. Extract this ZIP into the existing `/public_html/academy/academy-update/` folder (the staging subfolder under the configured `academy.vartexengg.com` document root). Allow replacement only within `academy-update`; never select or overwrite the parent `/public_html/academy/` Live application folder.
3. In the private directory above, create the `academy-update` subfolder and copy the existing private `config.php` into it.
4. Ensure the copied config retains `TADABBUR_ENTERPRISE_ENABLED` set to `1`. The API overrides the staging data/audio paths itself. Keep all credentials private.
5. Set private directory permissions so the PHP account can read the config and create the `data` and `audio` directories. Do not make the private directory web-accessible.

## Verification before use
1. Open `https://academy.vartexengg.com/academy-update/` and confirm the page loads.
2. Open `https://academy.vartexengg.com/academy-update/api/router.php?route=health` and verify the Enterprise API responds.
3. Confirm the staging database appears only at `tadabbur-enterprise-private/academy-update/data/academy.sqlite`.
4. Confirm the Live database timestamp and size remain unchanged.
5. Test login, student/guardian application, Principal approval, contact changes, and tenant isolation using test accounts only.

Do not enter real student data until all checks pass. This package does not change cPanel files or databases by itself.
