#!/usr/bin/env python3
"""Creates the MDOHS-branded cPanel ZIP from the verified Enterprise deployment ZIP."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import shutil

ROOT = Path(__file__).resolve().parent.parent
DOWNLOADS = ROOT / "public" / "downloads"
SOURCE = DOWNLOADS / "tadabburul-quran-enterprise-cpanel.zip"
OUTPUT = DOWNLOADS / "MDOHS-Hifz-Academy-cPanel.zip"
README = ROOT / "MDOHS-CPANEL-README.md"

if not SOURCE.is_file():
    raise SystemExit("Enterprise cPanel ZIP missing; run build:enterprise-cpanel-pack first.")
if not README.is_file():
    raise SystemExit("MDOHS-CPANEL-README.md missing.")

with ZipFile(SOURCE, "r") as src, ZipFile(OUTPUT, "w", ZIP_DEFLATED) as dst:
    for item in src.infolist():
        dst.writestr(item, src.read(item.filename))
    dst.write(README, "MDOHS-CPANEL-README.md")

with ZipFile(OUTPUT) as check:
    bad = check.testzip()
    if bad:
        raise SystemExit(f"Corrupt ZIP member: {bad}")
    names = set(check.namelist())
    required = {"index.html", "api/index.php", "api/lib.php", "MDOHS-CPANEL-README.md", "config/mdo-hs-madrasa.template.json"}
    missing = required - names
    if missing:
        raise SystemExit("MDOHS ZIP missing: " + ", ".join(sorted(missing)))

print(f"PASS: {OUTPUT.name} ({OUTPUT.stat().st_size} bytes)")
