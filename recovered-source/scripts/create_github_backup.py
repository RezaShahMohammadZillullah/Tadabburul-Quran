#!/usr/bin/env python3
"""Creates a clean, complete source-code backup ZIP ready to push to GitHub."""

import json
import os
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "downloads"
DIST_OUT_DIR = ROOT / "dist" / "downloads"
ARCHIVE_NAME = "tadabburul-quran-github-source.zip"

ROOT_FILES = [
    ".env.example",
    ".gitignore",
    "bun.lock",
    "favicon.ico",
    "index.html",
    "metadata.json",
    "package.json",
    "server.ts",
    "tsconfig.json",
    "vite.config.ts",
]

CAPACITOR_CONFIG = {
    "appId": "com.vartexengg.tadabbur",
    "appName": "তাদাব্বুরুল কুরআন",
    "webDir": "dist",
    "bundledWebRuntime": False,
    "android": {
        "backgroundColor": "#07110E",
    },
    "ios": {
        "backgroundColor": "#07110E",
    },
}

TWA_MANIFEST = {
    "packageId": "com.vartexengg.tadabbur",
    "host": "tadabbur.vartexengg.com",
    "name": "তাদাব্বুরুল কুরআন · Tadabburul Quran",
    "launcherName": "তাদাব্বুর",
    "display": "standalone",
    "themeColor": "#065F46",
    "navigationColor": "#081426",
    "backgroundColor": "#07110E",
    "enableNotifications": True,
    "startUrl": "/",
    "iconUrl": "https://tadabbur.vartexengg.com/pwa-512x512.png",
    "maskableIconUrl": "https://tadabbur.vartexengg.com/pwa-maskable-512x512.png",
    "splashScreenFadeOutDuration": 300,
    "appVersionName": "1.0.0",
    "appVersionCode": 1,
}

README_MD = """# Tadabburul Quran (তাদাব্বুরুল কুরআন) — Complete Reproducible Source Code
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
"""


def should_skip_public_rel(rel_path: Path) -> bool:
    parts = rel_path.parts
    if not parts:
        return False
    # Skip generated download packs and ephemeral chat image uploads
    if parts[0] == "downloads":
        return True
    if parts[:2] == ("assets", "aistudio"):
        return True
    return False


def build_github_backup() -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_zip = OUT_DIR / ARCHIVE_NAME

    file_count = 0
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fname in ROOT_FILES:
            fpath = ROOT / fname
            if fpath.is_file():
                zf.write(fpath, fname)
                file_count += 1

        for folder_name in ("src", "scripts"):
            base_dir = ROOT / folder_name
            if not base_dir.is_dir():
                continue
            for root_str, dirs, files in os.walk(base_dir):
                dirs[:] = [d for d in sorted(dirs) if d not in ("__pycache__", "node_modules", ".git")]
                root_path = Path(root_str)
                for file_name in sorted(files):
                    if file_name.endswith(".pyc"):
                        continue
                    full_path = root_path / file_name
                    arc_path = full_path.relative_to(ROOT)
                    zf.write(full_path, arc_path.as_posix())
                    file_count += 1

        public_dir = ROOT / "public"
        if public_dir.is_dir():
            for root_str, dirs, files in os.walk(public_dir):
                root_path = Path(root_str)
                rel_dir = root_path.relative_to(public_dir)
                if should_skip_public_rel(rel_dir):
                    dirs[:] = []
                    continue
                for file_name in sorted(files):
                    full_path = root_path / file_name
                    rel_file = full_path.relative_to(public_dir)
                    if should_skip_public_rel(rel_file):
                        continue
                    arc_path = full_path.relative_to(ROOT)
                    zf.write(full_path, arc_path.as_posix())
                    file_count += 1

        zf.writestr("capacitor.config.json", json.dumps(CAPACITOR_CONFIG, ensure_ascii=False, indent=2))
        file_count += 1
        zf.writestr("android-twa/twa-manifest.json", json.dumps(TWA_MANIFEST, ensure_ascii=False, indent=2))
        file_count += 1
        zf.writestr("README.md", README_MD)
        file_count += 1

    if (ROOT / "dist").is_dir():
        DIST_OUT_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy2(out_zip, DIST_OUT_DIR / ARCHIVE_NAME)

    print(f"Created {out_zip} ({file_count} files, {out_zip.stat().st_size / (1024 * 1024):.2f} MB)")
    return out_zip


if __name__ == "__main__":
    build_github_backup()
