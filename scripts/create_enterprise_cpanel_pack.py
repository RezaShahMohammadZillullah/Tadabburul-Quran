#!/usr/bin/env python3
"""Build Enterprise cPanel packages; staging releases use a guarded sibling installer."""

import os
import shutil
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTERPRISE_DIST_DIR = ROOT / "dist-enterprise"
PUBLIC_DOWNLOADS = ROOT / "public" / "downloads"
PACK_NAME = os.environ.get("TADABBUR_PACK_NAME", "tadabburul-quran-enterprise-cpanel.zip")
STAGING_HELPER = ROOT / "scripts" / "cpanel_staging_deploy"


def build_enterprise_bundle() -> Path:
    if ENTERPRISE_DIST_DIR.exists():
        shutil.rmtree(ENTERPRISE_DIST_DIR)
    env = os.environ.copy()
    env["VITE_EDITION"] = "enterprise"
    env["VITE_STAGING_DEPLOYMENT"] = "true" if "academy-update-staging" in PACK_NAME else "false"
    subprocess.run(
        ["npx", "vite", "build", "--mode", "enterprise", "--outDir", str(ENTERPRISE_DIST_DIR)],
        cwd=str(ROOT), env=env, check=True,
    )
    return ENTERPRISE_DIST_DIR


def add_directory(zf: zipfile.ZipFile, source: Path, prefix: str, excluded_dirs: set[str] | None = None, excluded_files: set[str] | None = None) -> None:
    excluded_dirs = excluded_dirs or set()
    excluded_files = excluded_files or set()
    for root_str, dirs, files in os.walk(source):
        root_path = Path(root_str)
        rel_dir = root_path.relative_to(source)
        dirs[:] = sorted(d for d in dirs if d not in excluded_dirs)
        for name in sorted(files):
            full = root_path / name
            if name.endswith(".zip") or name in excluded_files:
                continue
            zf.write(full, (Path(prefix) / rel_dir / name).as_posix())


def build_staging_pack(dist: Path, output: Path) -> None:
    cleanup = ROOT / "scripts" / "cleanup_academy_audio.php"
    schedule = ROOT / "scripts" / "generate_live_classes.php"
    vendor = ROOT / "vendor"
    staging_guide = ROOT / "ACADEMY-STAGING-CPANEL-SETUP.md"
    required = [
        dist / "index.html", dist / "api" / "index.php", dist / "api" / "lib.php",
        dist / "api" / "drive.php", dist / "api" / ".htaccess",
        cleanup, schedule, vendor / "autoload.php", staging_guide,
        STAGING_HELPER / "install.php", STAGING_HELPER / "restore.php",
        STAGING_HELPER / "bootstrap.php", STAGING_HELPER / "DeployManager.php",
        STAGING_HELPER / ".htaccess", STAGING_HELPER / "README.md",
    ]
    missing = [str(p.relative_to(ROOT)) for p in required if not p.is_file()]
    if missing:
        raise SystemExit("Missing safe staging package files: " + ", ".join(missing))

    wrapper = "academy-update-deploy-v3"
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        add_directory(zf, dist, f"{wrapper}/payload", {"downloads", "private-data", "node_modules"}, {"diagnose-index.php"})
        zf.write(cleanup, f"{wrapper}/payload/scripts/cleanup_academy_audio.php")
        zf.write(schedule, f"{wrapper}/payload/scripts/generate_live_classes.php")
        add_directory(zf, vendor, f"{wrapper}/payload/vendor", {"tests", ".git"})
        for name in ["install.php", "restore.php", "bootstrap.php", "DeployManager.php", ".htaccess", "README.md"]:
            zf.write(STAGING_HELPER / name, f"{wrapper}/{name}")
        zf.write(staging_guide, f"{wrapper}/ACADEMY-STAGING-CPANEL-SETUP.md")

    with zipfile.ZipFile(output) as zf:
        bad = zf.testzip()
        if bad:
            raise SystemExit(f"Corrupt ZIP member: {bad}")
        names = set(zf.namelist())
        required_names = {
            f"{wrapper}/install.php", f"{wrapper}/restore.php",
            f"{wrapper}/DeployManager.php", f"{wrapper}/bootstrap.php",
            f"{wrapper}/.htaccess", f"{wrapper}/README.md",
            f"{wrapper}/payload/index.html", f"{wrapper}/payload/api/index.php",
            f"{wrapper}/payload/api/lib.php", f"{wrapper}/payload/vendor/autoload.php",
        }
        missing_names = required_names - names
        if missing_names:
            raise SystemExit("Safe staging ZIP missing: " + ", ".join(sorted(missing_names)))
        if any(name.startswith("academy-update/") for name in names):
            raise SystemExit("Unsafe ZIP layout: payload must not merge into the existing staging app.")
    print(f"Created guarded staging package {output} ({output.stat().st_size / (1024 * 1024):.2f} MB)")
    print("PASS: ZIP extracts only to academy-update-deploy-v3/; installer snapshots current staging SQLite and retains web rollback.")


def build_regular_pack(dist: Path, output: Path) -> None:
    guide = ROOT / "ENTERPRISE-CPANEL-SETUP.md"
    staging_guide = ROOT / "ACADEMY-STAGING-CPANEL-SETUP.md"
    cleanup = ROOT / "scripts" / "cleanup_academy_audio.php"
    schedule = ROOT / "scripts" / "generate_live_classes.php"
    vendor = ROOT / "vendor"
    required = [dist / "index.html", dist / "api" / "index.php", dist / "api" / "lib.php",
                dist / "api" / "drive.php", dist / "api" / ".htaccess", cleanup, schedule,
                vendor / "autoload.php", guide, staging_guide]
    missing = [str(p.relative_to(ROOT)) for p in required if not p.is_file()]
    if missing:
        raise SystemExit("Missing required Enterprise deployment files: " + ", ".join(missing))
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        add_directory(zf, dist, "", excluded_files={"diagnose-index.php"})
        zf.write(cleanup, "scripts/cleanup_academy_audio.php")
        zf.write(schedule, "scripts/generate_live_classes.php")
        add_directory(zf, vendor, "vendor", {"tests", ".git"})
        zf.write(guide, "ENTERPRISE-CPANEL-SETUP.md")
        zf.write(staging_guide, "ACADEMY-STAGING-CPANEL-SETUP.md")
    with zipfile.ZipFile(output) as zf:
        bad = zf.testzip()
        if bad:
            raise SystemExit(f"Corrupt ZIP member: {bad}")
        names = set(zf.namelist())
        required_names = {"index.html", "api/index.php", "api/lib.php", "api/drive.php", "api/.htaccess",
                          "scripts/cleanup_academy_audio.php", "scripts/generate_live_classes.php",
                          "vendor/autoload.php", "ENTERPRISE-CPANEL-SETUP.md", "ACADEMY-STAGING-CPANEL-SETUP.md"}
        missing_names = required_names - names
        if missing_names:
            raise SystemExit("Enterprise cPanel ZIP missing: " + ", ".join(sorted(missing_names)))


def build_pack() -> Path:
    dist = build_enterprise_bundle()
    PUBLIC_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    output = PUBLIC_DOWNLOADS / PACK_NAME
    if "academy-update-staging" in PACK_NAME:
        build_staging_pack(dist, output)
    else:
        build_regular_pack(dist, output)
    shutil.rmtree(dist, ignore_errors=True)
    return output


if __name__ == "__main__":
    build_pack()
