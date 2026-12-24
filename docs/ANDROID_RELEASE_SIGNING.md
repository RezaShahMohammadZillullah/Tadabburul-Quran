# Android release signing

The Android package uses `com.vartexengg.tadabbur`. Every installable update must be signed with the **same private keystore** as the previous install. Never generate a new key for a later release.

## Important limitation for existing installs

The earlier GitHub Actions workflow built only a debug APK on an ephemeral runner and did not preserve its debug keystore. The private key for that old APK cannot be reconstructed from the APK certificate. A release signed with the permanent key configured below therefore **cannot update installations signed by that old debug key**. Do not ask existing users to uninstall the old app: uninstalling can erase WebView local storage and offline data.

This workflow secures future releases; it does not solve migration of data from those legacy installs. Keep the legacy app installed until a separately tested migration path exists.

## One-time key creation (Windows)

Run this once on a trusted Windows computer with JDK `keytool` available:

```powershell
keytool -genkeypair -v -keystore tadabbur-release.jks -storetype JKS -keyalg RSA -keysize 3072 -validity 10000 -alias tadabbur-release
```

Choose strong, unique keystore and key passwords. Keep the `.jks` file and both passwords in two secure backup locations. Losing any of them prevents future updates. Never commit the keystore or passwords to Git.

Create the Base64 value for the GitHub secret:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\tadabbur-release.jks")) | Set-Clipboard
```

## GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and create:

- `ANDROID_KEYSTORE_BASE64` — the Base64 value copied above
- `ANDROID_KEYSTORE_PASSWORD` — keystore password
- `ANDROID_KEY_ALIAS` — `tadabbur-release`
- `ANDROID_KEY_PASSWORD` — key password

Do not put these values in workflow YAML, source code, issues, or commits.

## Build

After the four secrets are saved, run **Actions → Android signed release APK → Run workflow**. The workflow fails closed if any secret is missing, builds the Standard web assets into the Android package, verifies the APK signature, and uploads the signed APK plus SHA-256 checksum as an artifact.

The existing debug workflow remains for CI verification only. Do not distribute its debug APK as an update to release users.

## Before distribution

1. Confirm the APK certificate fingerprint matches the backed-up keystore.
2. Confirm `versionCode` is greater than the previous release.
3. Install over a test device that already has the immediately previous release signed with this same key.
4. Confirm WebView local storage, settings, bookmarks, Hifz state, prayer schedule, notification permissions, and audio playback survive the update.
5. Keep the previous APK and a tested rollback plan. Never ask users to uninstall to solve a signature mismatch.
