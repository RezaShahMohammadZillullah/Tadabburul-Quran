#!/usr/bin/env python3
"""Create a production-root PWA ZIP for public_html/web-app (no wrapper folder)."""

from pathlib import Path
import hashlib
import re
import zipfile
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUTPUT = ROOT / "tadabbur-pwa-live-v4.zip"
README_NAME = "DEPLOY-README-BN.txt"
ROLLBACK_NAME = "ROLLBACK-BN.txt"

README = """Tadabburul Quran — Live PWA v4

লক্ষ্য:
- cPanel path: public_html/web-app/
- ZIP extract করলে index.html, assets/, sw.js, manifest.webmanifest সরাসরি এই ফোল্ডারেই বসবে।
- ZIP-এর ভিতরে web-app/ বা অন্য কোনো wrapper folder নেই।

Extract করার আগে নিরাপত্তা:
1. cPanel File Manager খুলে public_html-এ যান।
2. web-app ফোল্ডারটি নির্বাচন করে Compress করুন।
3. Archive-টি public_html/web-app-pre-v4-rollback.zip নামে রাখুন (web-app ফোল্ডারের বাইরে)।
4. Compress শেষ হলে archive-এর ভেতরে web-app/ path আছে কি না যাচাই করুন।
5. এরপর ZIP-টি public_html/web-app/ এর ভেতরে upload করে Extract করুন এবং matching files overwrite করুন।
6. api/, downloads/, user data/config এবং অন্য অপ্রাসঙ্গিক server-side ফাইল delete করবেন না।

Deploy-এর পর:
- https://tadabbur.vartexengg.com/ খুলে hard refresh করুন।
- Settings-এ Waqt Audio controls, Namaz/Qibla, Qaida, share UI এবং audio পরীক্ষা করুন।
- পুরোনো tab বন্ধ করে নতুন tab খুলুন; service worker v4 update নিতে হবে।

ZIP-এ ইচ্ছাকৃতভাবে বাদ:
- api/ (বর্তমান server-side API অক্ষত রাখুন)
- downloads/ (server-hosted downloads অক্ষত রাখুন)
- diagnose-index.php (কখনো deploy করবেন না)
- .env / private configuration / database

Rollback:
ROLLBACK-BN.txt দেখুন।
"""

ROLLBACK = """ROLLBACK — Tadabbur PWA v4

আগে তৈরি করা cPanel backup:
public_html/web-app-pre-v4-rollback.zip

Restore:
1. cPanel File Manager-এ public_html/ খুলুন।
2. web-app-pre-v4-rollback.zip নির্বাচন করে Extract করুন।
3. Archive-এর ভেতরের web-app/ ফোল্ডারটি public_html/ এর ওপর restore/merge করুন; overwrite confirmation এলে Yes দিন।
4. Restore শেষে public_html/web-app/index.html, sw.js, manifest.webmanifest পুরোনো backup version হয়েছে কি না যাচাই করুন।
5. নতুন v3-only hashed assets থেকে গেলে সেগুলো পুরোনো index-এর সঙ্গে ব্যবহার হবে না; সেগুলো সরানো বাধ্যতামূলক নয়।
6. Browser-এ site reload করুন। প্রয়োজনে Chrome DevTools/Application/Service Workers থেকে পুরোনো worker unregister করে reload করুন।

গুরুত্বপূর্ণ:
- Backup ZIP তৈরি না করে Live ZIP extract করবেন না।
- Restore ZIP অবশ্যই public_html/ এর বাইরে রাখা হবে, যাতে ZIP নিজেই backup-এর মধ্যে ঢুকে না যায়।
- এই পদ্ধতি পুরোনো web-app ফাইলগুলো ফিরিয়ে আনে; public_html-এর অন্য folder স্পর্শ করে না।
"""

def main() -> None:
    if not (DIST / "index.html").is_file():
        raise SystemExit("dist/index.html missing; run npm run build:standard first.")

    index = (DIST / "index.html").read_text(encoding="utf-8")
    manifest_path = DIST / "manifest.webmanifest"
    worker_path = DIST / "sw.js"
    if not manifest_path.is_file() or not worker_path.is_file():
        raise SystemExit("Production PWA output is incomplete: sw.js or manifest missing.")
    manifest = manifest_path.read_text(encoding="utf-8")
    worker = worker_path.read_text(encoding="utf-8")

    if "/pwa-test/" in index or "/pwa-test/" in manifest or "/pwa-test/" in worker:
        raise SystemExit("Staging path leaked into production build.")
    if 'tadabbur-v4' not in worker:
        raise SystemExit("Generated service worker does not contain the tadabbur-v4 cache prefix.")
    if "sw-notifications.js" not in worker:
        raise SystemExit("Generated service worker is missing the notification extension.")
    if not (DIST / "sw-notifications.js").is_file():
        raise SystemExit("sw-notifications.js missing from production output.")

    # Verify every Workbox precache URL resolves to a real file in dist/.
    precache_urls = re.findall(r'url\\s*:\\s*"([^"]+)"', worker)
    if not precache_urls:
        raise SystemExit("Could not read the generated Workbox precache list.")
    missing_precache = []
    for entry in precache_urls:
        local_path = unquote(entry.split("?", 1)[0]).lstrip("/")
        if local_path in {"", "."}:
            local_path = "index.html"
        if not (DIST / local_path).is_file():
            missing_precache.append(entry)
    if missing_precache:
        raise SystemExit("Missing precache files: " + ", ".join(missing_precache))

    required_public = [
        "privacy.html",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
    ]
    for name in required_public:
        if not (DIST / name).is_file():
            raise SystemExit(f"Required public asset missing from build: {name}")
    workbox_files = sorted(DIST.glob("workbox-*.js"))
    if not workbox_files:
        raise SystemExit("Generated workbox-*.js runtime is missing.")

    adhan = DIST / "audio" / "prayer" / "mecca-adhan-two-takbirs.mp3"
    if not adhan.is_file() or adhan.stat().st_size < 1024:
        raise SystemExit("Required Waqt Adhan MP3 missing or unexpectedly small.")

    members = []
    for path in sorted(DIST.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(DIST)
        if rel.parts and rel.parts[0] in {"api", "downloads"}:
            continue
        if path.name == "diagnose-index.php":
            continue
        members.append((path, rel.as_posix()))

    # Vite versions differ in whether dotfiles from public/ are copied.
    # Always ship the authoritative no-cache rules for sw.js at the ZIP root.
    if not any(name == ".htaccess" for _, name in members):
        htaccess = ROOT / "public" / ".htaccess"
        if not htaccess.is_file():
            raise SystemExit("public/.htaccess missing; cannot guarantee no-cache headers.")
        members.append((htaccess, ".htaccess"))

    if not any(name == "index.html" for _, name in members):
        raise SystemExit("index.html missing from package.")
    if not any(name.startswith("assets/") for _, name in members):
        raise SystemExit("assets/ missing from package.")
    required = {"index.html", "sw.js", "manifest.webmanifest", "sw-notifications.js", ".htaccess"}
    missing = required - {name for _, name in members}
    if missing:
        raise SystemExit("Missing required root files: " + ", ".join(sorted(missing)))

    if OUTPUT.exists():
        OUTPUT.unlink()
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, name in members:
            archive.write(path, name)
        archive.writestr(README_NAME, README)
        archive.writestr(ROLLBACK_NAME, ROLLBACK)

    with zipfile.ZipFile(OUTPUT) as archive:
        bad = archive.testzip()
        if bad:
            raise SystemExit(f"ZIP integrity failure: {bad}")
        names = archive.namelist()
        if any(name.startswith("web-app/") for name in names):
            raise SystemExit("Unsafe wrapper folder found in ZIP.")
        if not {"index.html", "assets", "sw.js", "manifest.webmanifest", README_NAME, ROLLBACK_NAME}.issubset(set(names) | {"assets"}):
            raise SystemExit("ZIP root layout validation failed.")
        if any("diagnose-index.php" in name for name in names):
            raise SystemExit("Forbidden diagnose-index.php found in ZIP.")
        if any(name.startswith("api/") or name.startswith("downloads/") for name in names):
            raise SystemExit("Server-side api/ or downloads/ must not be overwritten.")
        if not any(name.startswith("workbox-") and name.endswith(".js") for name in names):
            raise SystemExit("ZIP is missing the Workbox runtime.")
        for required_name in ["privacy.html", "pwa-192x192.png", "pwa-512x512.png", "pwa-maskable-512x512.png"]:
            if required_name not in names:
                raise SystemExit(f"ZIP is missing {required_name}.")

    digest = hashlib.sha256(OUTPUT.read_bytes()).hexdigest()
    (ROOT / "tadabbur-pwa-live-v4.sha256").write_text(
        f"{digest}  {OUTPUT.name}\\n", encoding="utf-8"
    )
    print(f"PASS: live root ZIP ({OUTPUT.stat().st_size} bytes; {len(members)} app files; {len(precache_urls)} precache entries)")
    print(f"SHA256: {digest}")

if __name__ == "__main__":
    main()
