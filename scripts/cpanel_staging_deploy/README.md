# Academy staging safe deployment helper

**This is a staging-only installer. Never upload it into the Live Academy document root.**

## Required cPanel protection
Before opening either PHP page, use cPanel **Directory Privacy** to password-protect:
`/public_html/academy/academy-update-deploy-v2/`.
Do not share the directory password or any private config in chat. The ZIP is not an authentication mechanism; the hosting-level password protection is mandatory. Keep protection enabled while the deployment helper exists.

## Extraction location

## Updating an already-installed staging release

If the earlier `/public_html/academy/academy-update-deploy/` helper folder exists from a previous installation, leave it and its `state.json` untouched. This v2 package uses its own `academy-update-deploy-v2/` state and takes a fresh snapshot of the **current** staging database and app before updating. After v2 is installed, use only the v2 `restore.php` for this update; do not run Restore from the older helper, because that older snapshot predates later staging records.
Extract the package into `/public_html/academy/`. It creates a new sibling directory named `academy-update-deploy-v2`; it does not merge into the existing `academy-update` folder. The package payload is nested under `academy-update-deploy-v2/payload/`.

## Install
1. Confirm the existing staging app is `/public_html/academy/academy-update/`.
2. Confirm the private staging database exists at `/home/ACCOUNT/tadabbur-enterprise-private/academy-update/data/academy.sqlite`.
3. Open `https://academy.vartexengg.com/academy-update-deploy-v2/install.php` while authenticated through Directory Privacy.
4. Type `INSTALL-STAGING` and submit.
5. Wait for the success message. The old web directory is renamed to a sibling rollback folder (no duplicate web-tree copy); a consistent SQLite online backup is stored under the private `academy-update-deploy-v2-backups` folder before the swap.
6. Test staging only. Do not touch the Live Academy URL.

## Restore
1. Open the same protected folder's `restore.php`.
2. Type `RESTORE-STAGING` and submit.
3. The prior staging web tree and database snapshot are restored. The replaced web tree is retained under an `academy-update.__failed_*` sibling for diagnosis. **Database warning:** restore rewinds SQLite to the pre-install snapshot; staging records created or changed after installation are discarded.

## Important limits
- The installer refuses unexpected paths, symbolic links, missing payload markers, missing database, or missing SQLite3 support.
- It never edits private `config.php` or audio files and does not use the Live database path.
- Do not delete the rollback directory or private snapshot until the staging release has been validated.
- Keep Directory Privacy enabled. After validation, remove the deployment helper folder through cPanel File Manager only when you have confirmed restore is no longer needed.
- This helper requires PHP SQLite3 support and enough free private storage for one database snapshot. It reports errors rather than proceeding when prerequisites fail.
