#!/usr/bin/env python3
"""Builds the Enterprise edition as a cPanel-ready ZIP, including the PHP API and cron cleanup script."""

import os
import shutil
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTERPRISE_DIST_DIR = ROOT / "dist-enterprise"
PUBLIC_DOWNLOADS = ROOT / "public" / "downloads"
PACK_NAME = os.environ.get("TADABBUR_PACK_NAME", "tadabburul-quran-enterprise-cpanel.zip")


def build_enterprise_bundle() -> Path:
    if ENTERPRISE_DIST_DIR.exists():
        shutil.rmtree(ENTERPRISE_DIST_DIR)
    env = os.environ.copy()
    env["VITE_EDITION"] = "enterprise"
    env["VITE_STAGING_DEPLOYMENT"] = "true" if "academy-update-staging" in PACK_NAME else "false"
    subprocess.run(
        [
            "npx",
            "vite",
            "build",
            "--mode",
            "enterprise",
            "--outDir",
            str(ENTERPRISE_DIST_DIR),
        ],
        cwd=str(ROOT),
        env=env,
        check=True,
    )
    return ENTERPRISE_DIST_DIR


def build_pack() -> Path:
    dist = build_enterprise_bundle()
    is_staging = "academy-update-staging" in PACK_NAME
    if is_staging:
        # Keep the private Academy portal out of public search indexes and remove Standard-app SEO files.
        (dist / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
        (dist / "sitemap.xml").unlink(missing_ok=True)
        # This temporary diagnostic endpoint must never be included in a deployment package.
        (dist / "api" / "diagnose-index.php").unlink(missing_ok=True)
    PUBLIC_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    output = PUBLIC_DOWNLOADS / PACK_NAME
    guide = ROOT / "ENTERPRISE-CPANEL-SETUP.md"
    staging_guide = ROOT / "ACADEMY-STAGING-CPANEL-SETUP.md"
    cleanup = ROOT / "scripts" / "cleanup_academy_audio.php"
    schedule = ROOT / "scripts" / "generate_live_classes.php"\n    scripts_access = ROOT / "scripts" / ".htaccess"
    vendor = ROOT / "vendor"

    required = [
        dist / "index.html",
        dist / "api" / "index.php",
        dist / "api" / "lib.php",
        dist / "api" / "drive.php",
        dist / "api" / ".htaccess",
        cleanup,
        schedule,
        vendor / "autoload.php",
        guide,
        staging_guide,
    ]
    missing = [str(path.relative_to(ROOT)) for path in required if not path.is_file()]
    if missing:
        raise SystemExit("Missing required Enterprise deployment files: " + ", ".join(missing))

    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for root_str, dirs, files in os.walk(dist):
            root_path = Path(root_str)
            rel_dir = root_path.relative_to(dist)
            dirs[:] = sorted(
                d for d in dirs
                if d not in {"downloads", "private-data", "node_modules"}
            )
            if rel_dir.parts and rel_dir.parts[0] in {"downloads", "private-data"}:
                continue
            for file_name in sorted(files):
                if file_name.endswith(".zip"):
                    continue
                full_path = root_path / file_name
                zf.write(full_path, (rel_dir / file_name).as_posix())

        zf.write(cleanup, "scripts/cleanup_academy_audio.php")
        zf.write(schedule, "scripts/generate_live_classes.php")\n        zf.write(scripts_access, "scripts/.htaccess")
        for root_str, dirs, files in os.walk(vendor):
            root_path = Path(root_str)
            rel_dir = root_path.relative_to(ROOT)
            dirs[:] = sorted(d for d in dirs if d not in {"tests", ".git"})
            for file_name in sorted(files):
                zf.write(root_path / file_name, (rel_dir / file_name).as_posix())
        zf.write(guide, "ENTERPRISE-CPANEL-SETUP.md")
        zf.write(staging_guide, "ACADEMY-STAGING-CPANEL-SETUP.md")

    shutil.rmtree(dist, ignore_errors=True)
    with zipfile.ZipFile(output) as zf:
        bad = zf.testzip()
        if bad:
            raise SystemExit(f"Corrupt ZIP member: {bad}")
        names = set(zf.namelist())
        required_names = {
            "index.html",
            "api/index.php",
            "api/lib.php",
            "api/drive.php",
            "api/.htaccess",
            "scripts/cleanup_academy_audio.php",
            "scripts/generate_live_classes.php",\n            "scripts/.htaccess",
            "vendor/autoload.php",
            "ENTERPRISE-CPANEL-SETUP.md",
            "ACADEMY-STAGING-CPANEL-SETUP.md",
        }
        missing_names = required_names - names
        if missing_names:
            raise SystemExit("Enterprise cPanel ZIP missing: " + ", ".join(sorted(missing_names)))

    print(f"Created {output} ({output.stat().st_size / (1024 * 1024):.2f} MB)")
    print("PASS: Enterprise cPanel ZIP contains frontend, PHP API, Web Push dependency, daily schedule generator, and hourly audio cleanup script.")
    return output


if __name__ == "__main__":
    build_pack()
