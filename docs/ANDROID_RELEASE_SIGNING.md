# Android release signing

The Android package uses `com.vartexengg.tadabbur`. Every installable update after this transition must use the same permanent private keystore. Never generate a replacement key for a later release.

## Installed APK compatibility — do not uninstall

The CI debug APK is signed with a temporary runner key. A debug APK made on a temporary runner cannot be assumed to update an APK signed with the permanent release keystore.

The signed-release workflow uses the persistent private keystore stored in GitHub Actions secrets. Its successful CI run proves that the signing secrets are configured, but it does **not** prove which certificate is on the app currently installed on the product owner's phone.

**No clean-install transition is approved by default. Do not tell the owner to uninstall the existing app.** Uninstalling can erase WebView local storage, settings, bookmarks, Hifz/progress data, prayer preferences, and other local state. Android backup is disabled, so this data may not be recoverable.

Before asking the owner to install an update:
1. Build the APK using the persistent release keystore.
2. Verify its signing certificate fingerprint with `apksigner`.
3. Establish the signing certificate of the APK currently installed on the owner's device.
4. If fingerprints match, test an in-place update and confirm local data survives.
5. If fingerprints differ or cannot be established, stop. Do not uninstall or clear app data. Prepare a data-preserving migration/backup plan and obtain the owner's explicit approval before any clean install.

The debug APK is for CI verification only; do not distribute it as an app update.
 
## One-time key creation (Windows)

Run this once on a trusted Windows computer with JDK `keytool` available:

```powershell
keytool -genkeypair -v -keystore tadabbur-release.jks -storetype JKS -keyalg RSA -keysize 3072 -validity 10000 -alias tadabbur-release
```

When keytool asks for the key password, press Enter to use the same password as the keystore password. You only need one password. You do **not** need to remember or type it for future builds; GitHub Actions will use the saved repository secret.

Create the Base64 value for the GitHub secret:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\tadabbur-release.jks")) | Set-Clipboard
```

Keep a copy of `tadabbur-release.jks` on a secure offline backup (for example, a protected USB drive). The GitHub secret stores the working copy for CI, but GitHub will not show its value again after saving. If both the secret and the offline key backup are lost, future updates will be blocked.

## GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and create only these two secrets:

- `ANDROID_KEYSTORE_BASE64` — the Base64 value copied above
- `ANDROID_KEYSTORE_PASSWORD` — the one keystore password

The key alias is fixed in the project as `tadabbur-release`; the key password is the same as the keystore password. Do not put the keystore or password in workflow YAML, source code, issues, or commits.

## Build

After the two secrets are saved, run **Actions → Android signed release APK → Run workflow**. The workflow fails closed if a secret is missing, builds the Standard web assets into the Android package, verifies the Android APK signature with `apksigner`, and uploads the signed APK plus SHA-256 checksum as an artifact.

The debug workflow remains for CI verification only. Do not distribute its debug APK as a user update.

## Before distribution

1. Confirm the APK certificate fingerprint matches the permanent keystore.
2. Confirm `versionCode` is greater than the previous app release.
3. Install the new APK on a test device after removing the legacy debug-signed install; verify the clean-install flow.
4. Confirm prayer scheduling, notification permission prompts, Fajr/Maghrib audio sequence, other-prayer Adhan, and app navigation work.
5. Publish the clean-install warning with the APK. Keep the signed APK and checksum as the release record.
6. For all later releases, install over the previous release signed with this same permanent key and verify local data survives.
