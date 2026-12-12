#!/usr/bin/env python3
"""Packages the compiled dist/ PWA plus Android TWA/Capacitor & Windows distribution configs into a clean ZIP pack."""

import json
import os
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
PUBLIC_DOWNLOADS = ROOT / "public" / "downloads"
DIST_DOWNLOADS = DIST_DIR / "downloads"
PACK_NAME = "tadabburul-quran-app-pack.zip"


def build_pack() -> Path:
    if not DIST_DIR.exists():
        raise SystemExit("dist/ does not exist. Run `npm run build` first.")

    PUBLIC_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    out_zip = PUBLIC_DOWNLOADS / PACK_NAME

    twa_manifest = {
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
        "shortcuts": [
            {
                "name": "কোরআন পড়ুন",
                "shortName": "কোরআন",
                "url": "/?openTab=quran",
                "chosenIconUrl": "https://tadabbur.vartexengg.com/pwa-192x192.png",
            },
            {
                "name": "হিফজুল কুরআন",
                "shortName": "হিফজ",
                "url": "/?openTab=hifz",
                "chosenIconUrl": "https://tadabbur.vartexengg.com/pwa-192x192.png",
            },
        ],
    }

    capacitor_config = {
        "appId": "com.vartexengg.tadabbur",
        "appName": "তাদাব্বুরুল কুরআন",
        "webDir": "..",
        "bundledWebRuntime": False,
        "android": {
            "backgroundColor": "#07110E",
        },
        "ios": {
            "backgroundColor": "#07110E",
        },
    }

    assetlinks = [
        {
            "relation": ["delegate_permission/common.handle_all_urls"],
            "target": {
                "namespace": "android_app",
                "package_name": "com.vartexengg.tadabbur",
                "sha256_cert_fingerprints": [
                    "REPLACE_WITH_YOUR_PLAY_APP_SIGNING_OR_KEYSTORE_SHA256"
                ],
            },
        }
    ]

    guide_md = """# Tadabburul Quran (তাদাব্বুরুল কুরআন) — Application Distribution Pack
Crafted by **Vartex Engineering**

## Contents of This Pack
- **ZIP Root (`index.html`, `sw.js`, `manifest.webmanifest`, `assets/`, icons, `privacy.html`, `Features-and-Settings-Guide.pdf`)** — Complete production-ready Progressive Web App ready to extract directly inside your cPanel domain folder (no nested `web-app/` wrapper folder).
- `android-twa-capacitor/twa-manifest.json` — Bubblewrap / Google Play Trusted Web Activity (`.aab` / `.apk`) configuration (`tadabbur.vartexengg.com`).
- `android-twa-capacitor/capacitor.config.json` — Capacitor wrapper config if you want to compile an offline standalone Android `.apk` / iOS `.ipa` locally.
- `android-twa-capacitor/.well-known/assetlinks.json` — Digital Asset Links template for verifying your domain on Google Play.
- `vartexengg-website/apps.html` — Updated `apps.html` for `https://vartexengg.com/apps.html` with the new **Tadabburul Quran** app card ready to upload to cPanel `public_html/apps.html`.

---

## Option 1: Instant Zero-Store Distribution (Shareable Installable App Link)
1. Upload this `.zip` inside your cPanel domain root folder (e.g., `public_html/web-app` or your addon domain root) and extract directly so `index.html`, `sw.js`, and `assets/` overwrite existing files in place.
2. Share the HTTPS URL (`https://tadabbur.vartexengg.com`) with users:
   - **Android (Chrome):** Opens with one-tap **Install App** prompt or menu -> *Install app* (installs with the Tadabbur Green Dome icon, standalone window, offline mode & notifications).
   - **Windows / macOS (Chrome or Edge):** Address bar **Install** button installs it as a standalone desktop app.
   - **iPhone / iPad (Safari):** *Share* -> *Add to Home Screen* installs it cleanly onto the iOS Home Screen.

## Option 2: Android `.apk` (Direct Share) & `.aab` (Google Play Store)
### Using PWABuilder (Fastest, No Android Studio needed):
1. Deploy the root web files to `https://tadabbur.vartexengg.com` (Privacy Policy will be live at `https://tadabbur.vartexengg.com/privacy.html`).
2. Visit `https://www.pwabuilder.com`, enter `https://tadabbur.vartexengg.com`, and click **Package for stores -> Android**.
3. Download the generated `.aab` (for Google Play Store) and `assetlinks.json`, and place `assetlinks.json` at `/.well-known/assetlinks.json` on your web server (and later add Play App Signing SHA-256 from Play Console).

### Or Offline Standalone `.apk` via Capacitor:
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
cp android-twa-capacitor/capacitor.config.json .
npx cap add android
npx cap sync android
npx cap open android   # Build -> Build Bundle(s) / APK(s)
```

## Option 3: Windows Desktop `.msix` / Microsoft Store
1. Deploy `web-app/` to HTTPS.
2. On `https://www.pwabuilder.com`, select **Windows** to download the `.msix` package ready for direct Windows distribution or Microsoft Store submission.
"""

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for root_str, _, files in os.walk(DIST_DIR):
            root_path = Path(root_str)
            rel_dir = root_path.relative_to(DIST_DIR)
            # Never nest downloads/, chat attachments, or existing cPanel azkar-audio/bn/*.mp3 inside the cPanel update zip
            if rel_dir.parts and (
                rel_dir.parts[0] in {"downloads", "api"}
                or rel_dir.parts[:2] == ("assets", "aistudio")
                or rel_dir.parts[:2] == ("azkar-audio", "bn")
            ):
                continue
            for file_name in sorted(files):
                if file_name.endswith(".zip"):
                    continue
                full_path = root_path / file_name
                arc_path = rel_dir / file_name
                zf.write(full_path, arc_path.as_posix())

        zf.writestr(
            "android-twa-capacitor/twa-manifest.json",
            json.dumps(twa_manifest, ensure_ascii=False, indent=2),
        )
        zf.writestr(
            "android-twa-capacitor/capacitor.config.json",
            json.dumps(capacitor_config, ensure_ascii=False, indent=2),
        )
        zf.writestr(
            "android-twa-capacitor/.well-known/assetlinks.json",
            json.dumps(assetlinks, ensure_ascii=False, indent=2),
        )
        vartex_apps_file = ROOT / "scripts" / "vartexengg-apps.html"
        if vartex_apps_file.exists():
            zf.write(vartex_apps_file, "vartexengg-website/apps.html")
        vartex_sitemap_file = ROOT / "scripts" / "vartexengg-sitemap.xml"
        if vartex_sitemap_file.exists():
            zf.write(vartex_sitemap_file, "vartexengg-website/sitemap.xml")
        zf.writestr("DISTRIBUTION_GUIDE.md", guide_md)

    DIST_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    shutil.copy2(out_zip, DIST_DOWNLOADS / PACK_NAME)
    print(f"Created {out_zip} ({out_zip.stat().st_size / 1024:.1f} KB)")
    return out_zip


if __name__ == "__main__":
    build_pack()
