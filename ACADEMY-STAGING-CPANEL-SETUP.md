# Tadabburul Quran Academy — Safe Staging Deployment

This guide is for the staging application only:
`https://academy.vartexengg.com/academy-update/`

**Do not use a staging package on the Live Academy folder or the Standard app.** The guarded staging ZIP does not extract over the current app.

## What the ZIP does

The archive contains one top-level folder named `academy-update-deploy-v2/`. Extract it into:
`/public_html/academy/`

It creates a new sibling folder:
`/public_html/academy/academy-update-deploy-v2/`

It does not merge files into the existing:
`/public_html/academy/academy-update/`

The installer builds a consistent SQLite snapshot before changing the web app, then renames the old staging web folder to a rollback sibling and activates the new payload. The database snapshot is stored outside `public_html` under the private staging directory. The old web tree is retained without making a second full copy.

## Mandatory cPanel protection

## Updating an already-installed staging release

If `/public_html/academy/academy-update-deploy/` already exists from the previous staging deployment, do not delete it, overwrite it, or run its Restore page for this update. This package extracts into the separate `/public_html/academy/academy-update-deploy-v2/` folder, whose installer takes a new snapshot of the **current** staging app and database. After the v2 update, use only `academy-update-deploy-v2/restore.php` to roll back this release. The older helper's snapshot predates later staging records and must not be used for this update.

Before opening the installer, use **cPanel → Directory Privacy** to password-protect:
`/public_html/academy/academy-update-deploy-v2/`

Keep that protection enabled during installation, testing, and rollback. Do not share the directory password or private configuration in chat. Do not expose the installer publicly.

## Preconditions

- The current staging app exists at `/public_html/academy/academy-update/`.
- Its private config remains at `/home/ACCOUNT/tadabbur-enterprise-private/academy-update/config.php`.
- Its database exists at `/home/ACCOUNT/tadabbur-enterprise-private/academy-update/data/academy.sqlite`.
- PHP has the `SQLite3` extension enabled.
- There is enough free private storage for one SQLite snapshot.
- Do not copy or point staging to the Live database. The staging API continues to use its own private `academy-update/data` and `academy-update/audio` directories.

## Install using cPanel File Manager

1. Upload the ZIP to `/public_html/academy/`.
2. Extract it there. Confirm the new `academy-update-deploy-v2` folder appears beside the existing `academy-update` folder.
3. Enable Directory Privacy for the new deployment folder.
4. Open `https://academy.vartexengg.com/academy-update-deploy-v2/install.php`.
5. Type `INSTALL-STAGING` and submit once. Do not refresh or submit repeatedly while it is running.
6. Confirm the success message, then test only the staging URL.

## Restore

1. Open `https://academy.vartexengg.com/academy-update-deploy-v2/restore.php`.
2. Type `RESTORE-STAGING` and submit once.
3. Confirm the previous staging web app and database are back.

The replaced web app is retained in an `academy-update.__failed_*` folder for diagnosis. **Database warning:** restore rewinds SQLite to the snapshot taken before installation; any staging records created or changed after installation will be discarded. The snapshot and rollback folder must not be deleted until the release is accepted.

## Boundaries

- The helper refuses unexpected folder names, symlinks, missing payload markers, missing private database, or missing SQLite3 support.
- It does not modify Live files, private config, audio, or Standard app.
- It does not create a second copy of the entire web app; it uses a same-filesystem rename for the web rollback.
- Keep Directory Privacy enabled until the deployment helper folder is removed after validation.
- This deployment has not been approved for production use merely because the ZIP builds. The GitHub integration test must pass, and staging itself must be tested before cleanup.
