#!/usr/bin/env python3
"""Build a self-contained PWA staging ZIP that cannot overwrite the live app root."""

from pathlib import Path
import hashlib
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
STAGE = ROOT / "tadabbur-pwa-staging"
OUTPUT = ROOT / "tadabbur-pwa-staging.zip"

README = """Tadabburul Quran — Isolated PWA Staging

নিরাপদ staging পরীক্ষা:
1) cPanel File Manager খুলুন।
2) Standard app-এর document root public_html/web-app-এর ভিতরে pwa-test নামে নতুন ফোল্ডার তৈরি করুন।
3) প্রথমে ওই ফোল্ডারে cPanel Directory Privacy চালু করে password দিন। এতে live app পরিবর্তিত হবে না।
4) ZIP-এর tadabbur-pwa-staging ফোল্ডারের ভেতরের সব contents pwa-test ফোল্ডারের ভিতরে Extract করুন। wrapper folder আবার তৈরি করবেন না।
5) https://tadabbur.vartexengg.com/pwa-test/ খুলে Settings-এ Waqt Audio test controls যাচাই করুন।
6) পরীক্ষা চলাকালে browser tab খোলা ও দৃশ্যমান রাখুন। PWA background playback নিশ্চিত নয়।

গুরুত্বপূর্ণ:
- এটি শুধু /pwa-test/ path-এর জন্য build করা; live root app-এর জন্য নয়।
- public_html/web-app-এর root index.html, assets, sw.js বা manifest.webmanifest স্পর্শ করবেন না।
- ZIP-এ root .htaccess নেই; cPanel Directory Privacy-এর generated .htaccess অক্ষত থাকবে।
- api/.htaccess শুধু staging-এর API routing-এর জন্য রাখা হয়েছে; এটি root privacy file নয়।
- private database/configuration এই ZIP-এ নেই।
"""

ROLLBACK = """STAGING ROLLBACK — live app untouched

- cPanel File Manager-এ public_html/web-app/pwa-test খুলুন।
- staging folder-টি pwa-test-disabled নামে Rename করুন; এতে সঙ্গে সঙ্গে staging বন্ধ হবে।
- সম্পূর্ণ সরাতে চাইলে pwa-test-disabled folder Delete করুন।
- এতে live Tadabbur app-এর root files পরিবর্তিত হবে না।
- আবার চালু করতে pwa-test-disabled-কে pwa-test নাম দিন।
- pwa-test folder আগে থেকেই থাকলে extract করার আগে সেটি pwa-test-backup-YYYYMMDD নামে Rename করুন; কখনো overwrite করবেন না।
"""


def main() -> None:
    if not (DIST / "index.html").is_file():
        raise SystemExit("dist/index.html missing; run npm run build:standard first.")
    adhan = DIST / "audio" / "prayer" / "mecca-adhan-two-takbirs.mp3"
    if not adhan.is_file() or adhan.stat().st_size < 1024:
        raise SystemExit("Required Waqt Adhan MP3 is missing or unexpectedly small: dist/audio/prayer/mecca-adhan-two-takbirs.mp3")
    with adhan.open("rb") as audio_file:
        signature = audio_file.read(3)
    if signature != b"ID3" and not (signature[0] == 0xFF and (signature[1] & 0xE0) == 0xE0):
        raise SystemExit("Required Waqt Adhan file does not have a recognizable MP3 signature.")
    for name in ("sw.js", "manifest.webmanifest"):
        if not (DIST / name).is_file():
            raise SystemExit(f"dist/{name} missing.")
    index = (DIST / "index.html").read_text(encoding="utf-8")
    manifest = (DIST / "manifest.webmanifest").read_text(encoding="utf-8")
    worker = (DIST / "sw.js").read_text(encoding="utf-8")
    for label, value in (("index.html", index), ("manifest", manifest), ("service worker", worker)):
        if "/pwa-test/" not in value:
            raise SystemExit(f"{label} does not contain the /pwa-test/ base path.")
    if STAGE.exists():
        shutil.rmtree(STAGE)
    shutil.copytree(DIST, STAGE)

    # Never ship the build's root .htaccess: cPanel Directory Privacy creates
    # its own file in pwa-test and extraction must not overwrite that protection.
    root_htaccess = STAGE / ".htaccess"
    if root_htaccess.exists():
        root_htaccess.unlink()

    # The source build may contain a temporary diagnostic PHP file; never ship it.
    for diagnostic in STAGE.rglob("diagnose-index.php"):
        diagnostic.unlink()

    (STAGE / "STAGING-README-BN.txt").write_text(README, encoding="utf-8")
    (STAGE / "ROLLBACK-BN.txt").write_text(ROLLBACK, encoding="utf-8")

    if OUTPUT.exists():
        OUTPUT.unlink()
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(STAGE.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(ROOT).as_posix())

    with zipfile.ZipFile(OUTPUT) as archive:
        bad = archive.testzip()
        if bad:
            raise SystemExit(f"ZIP integrity failed at {bad}")
        names = archive.namelist()
        required = {
            "tadabbur-pwa-staging/index.html",
            "tadabbur-pwa-staging/sw.js",
            "tadabbur-pwa-staging/manifest.webmanifest",
            "tadabbur-pwa-staging/audio/prayer/mecca-adhan-two-takbirs.mp3",
            "tadabbur-pwa-staging/STAGING-README-BN.txt",
            "tadabbur-pwa-staging/ROLLBACK-BN.txt",
        }
        missing = required - set(names)
        if missing:
            raise SystemExit("Missing ZIP members: " + ", ".join(sorted(missing)))
        if not names or any(not n.startswith("tadabbur-pwa-staging/") for n in names):
            raise SystemExit("Unsafe ZIP layout: files must stay inside the staging wrapper.")
        if "tadabbur-pwa-staging/.htaccess" in names:
            raise SystemExit("Forbidden root .htaccess found; preserve cPanel Directory Privacy.")
        if any("diagnose-index.php" in n for n in names):
            raise SystemExit("Forbidden diagnostic PHP file found in ZIP.")

    digest = hashlib.sha256(OUTPUT.read_bytes()).hexdigest()
    (ROOT / "tadabbur-pwa-staging.sha256").write_text(
        f"{digest}  tadabbur-pwa-staging.zip\n", encoding="utf-8"
    )
    print(f"PASS: isolated staging ZIP ({OUTPUT.stat().st_size} bytes)")
    print(f"SHA256: {digest}")


if __name__ == "__main__":
    main()
