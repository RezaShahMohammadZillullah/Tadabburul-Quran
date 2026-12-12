# Tadabburul Quran (তাদাব্বুরুল কুরআন) — Distribution Guide
Crafted by **Vartex Engineering** (`vartexengg.com` / `tadabbur.vartexengg.com`)

## Option 1: Build Android `.apk` Directly on GitHub (No Local Setup Needed)
1. Push this repository to GitHub.
2. Open your repository on GitHub -> **Actions** tab -> **Build Android APK** -> **Run workflow**.
3. Wait for the workflow to finish, then download the `tadabburul-quran-debug-apk` artifact containing `app-debug.apk`.

## Option 2: Build Standalone Offline `.apk` / `.aab` Locally with Capacitor
Requires Node.js 20+, Java 21, and Android Studio / Android SDK:
```bash
npm install
npm run build
cp public/index.html dist/index.html
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
In Android Studio, select **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** (or **Generate Signed Bundle / APK** for Play Store `.aab`).

## Option 3: Google Play `.aab` via PWABuilder (Lightweight TWA)
1. Deploy the `public/` folder (excluding any `.zip` archives) to `https://tadabbur.vartexengg.com`.
2. Open `https://www.pwabuilder.com`, enter `https://tadabbur.vartexengg.com`, and package for **Android**.
3. Upload `android-twa-capacitor/.well-known/assetlinks.json` (with your Play App Signing SHA-256 fingerprint) to `/.well-known/assetlinks.json` on your web server.
