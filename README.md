# Tadabburul Quran (তাদাব্বুরুল কুরআন) — Source Backup & APK Build Repository

Crafted by **Vartex Engineering** (`https://vartexengg.com` | `https://tadabbur.vartexengg.com`).

## Repository Contents
- `src/` — React + TypeScript entrypoint (`main.tsx`, `BnAudioDemo.tsx`, `App.tsx`, `index.css`).
- `public/` — Complete production PWA web application (latest `v26` bundle `assets/index-Bp42OsQP-v26.js`, `assets/index-pzs5rHj5.css`, `sw.js`, `manifest.webmanifest`, `azkar-audio/bn/` trimmed Bangla audio clips, and full offline `demo-bn/` sample audio & timestamps).
- `tools/bn-audio-splitter/` — Bangla audio timestamp alignment & splitting utilities.
- `capacitor.config.json` & `android-twa-capacitor/` — Capacitor & Play Store TWA configuration (`com.vartexengg.tadabbur`).
- `.github/workflows/build-apk.yml` — One-click GitHub Actions workflow to build an Android `.apk` directly in the cloud.

## Quick Start (Web Build)
```bash
npm install
npm run build
```

## Build Android APK from This Repository

### Method A: One-Click Cloud Build via GitHub Actions
1. Upload/push this project to your GitHub repository.
2. Go to **Actions** -> **Build Android APK** -> click **Run workflow**.
3. Download the generated `app-debug.apk` from the workflow **Artifacts**.

### Method B: Local Build with Capacitor + Android Studio
```bash
npm install
npm run build
cp public/index.html dist/index.html
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
From Android Studio, choose **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** (or **Generate Signed Bundle / APK** for a release `.apk` / `.aab`).

> Note: `cp public/index.html dist/index.html` ensures the standalone production app opens directly inside the APK without the `BnAudioDemo` test overlay.
