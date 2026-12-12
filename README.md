# Tadabburul Quran (তাদাব্বুরুল কুরআন) — Complete Reproducible Source Code
Crafted by **Vartex Engineering** (`https://tadabbur.vartexengg.com` · `https://www.vartexengg.com`)

Unzipping this archive restores the exact full project (UI, 6,236-ayah smart phonetic & semantic search index, audio assets, service worker, Tailwind CSS, PWA manifest, and Capacitor APK configuration) ready to rebuild identically or package as a native Android `.apk` / `.aab`.

## 1. Prerequisites
- **Node.js 20+** and **npm** (or **Bun**)
- **Python 3** (optional, for generating cPanel/source ZIP packs)
- For Android `.apk`: **Java JDK 17+** and **Android Studio / Android SDK**

## 2. Reproduce Exact Web Build (cPanel / Static Hosting)
```bash
npm install
npm run lint
npm run build
```
- Local dev preview (`http://localhost:3000`): `npm run dev`
- Ready-to-upload cPanel distribution ZIP (`dist/` + assets): `npm run build:pack` (creates `public/downloads/tadabburul-quran-app-pack.zip`)

## 3. Build Standalone Android `.apk` (Using Included `capacitor.config.json`)
`capacitor.config.json` is already preconfigured at the project root pointing `webDir` to `dist/`. After extracting:
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
```
Then build the APK:
- **Via Android Studio:** `npx cap open android` -> **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**
- **Via Command Line (Gradle):**
```bash
cd android && ./gradlew assembleDebug
```
Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`

For offline exact-time prayer alarms (`SCHEDULE_EXACT_ALARM`) inside the native Android build, pair Capacitor with `@capacitor/local-notifications` before running `npx cap sync android`.

## 4. Push to GitHub
```bash
git init
git add .
git commit -m "Tadabburul Quran complete source backup"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git push -u origin main
```
