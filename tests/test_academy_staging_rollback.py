#!/usr/bin/env python3
"""Filesystem rehearsal for the cPanel Academy staging rollback instructions.

This test uses temporary directories only; it never touches a real hosting path.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import shutil


def make_backup(source: Path, archive: Path) -> None:
    with ZipFile(archive, "w") as zf:
        for path in source.rglob("*"):
            if path.is_file():
                zf.write(path, path.relative_to(source).as_posix())


def restore_backup(archive: Path, target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    with ZipFile(archive) as zf:
        zf.extractall(target)


def test_upgrade_rollback(root: Path) -> None:
    public_root = root / "public_html" / "academy"
    private_root = root / "private"
    public_live = public_root / "academy-update"
    private_live = private_root / "academy-update"
    public_live.mkdir(parents=True)
    private_live.mkdir(parents=True)
    (public_live / "index.html").write_text("previous staging build", encoding="utf-8")
    (private_live / "config.php").write_text("previous private config", encoding="utf-8")
    (private_live / "data.sqlite").write_text("previous staging database", encoding="utf-8")

    public_backup = root / "public-backup.zip"
    private_backup = root / "private-backup.zip"
    make_backup(public_live, public_backup)
    make_backup(private_live, private_backup)

    (public_live / "index.html").write_text("failed new build", encoding="utf-8")
    (public_live / "new-asset.js").write_text("failed asset", encoding="utf-8")
    (private_live / "data.sqlite").write_text("modified test database", encoding="utf-8")
    (private_live / "new-audio.mp3").write_text("test audio", encoding="utf-8")

    public_failed = public_root / "academy-update-failed-test"
    private_failed = private_root / "academy-update-private-failed-test"
    public_live.rename(public_failed)
    private_live.rename(private_failed)
    restore_backup(public_backup, public_live)
    restore_backup(private_backup, private_live)

    assert (public_live / "index.html").read_text(encoding="utf-8") == "previous staging build"
    assert (private_live / "config.php").read_text(encoding="utf-8") == "previous private config"
    assert (private_live / "data.sqlite").read_text(encoding="utf-8") == "previous staging database"
    assert (public_failed / "new-asset.js").is_file()
    assert (private_failed / "new-audio.mp3").is_file()


def test_first_install_rollback(root: Path) -> None:
    public_root = root / "first-install" / "public_html" / "academy"
    private_root = root / "first-install" / "private"
    public_live = public_root / "academy-update"
    private_live = private_root / "academy-update"
    public_live.mkdir(parents=True)
    private_live.mkdir(parents=True)
    (public_live / "index.html").write_text("failed first install", encoding="utf-8")
    (private_live / "config.php").write_text("staging config", encoding="utf-8")

    public_failed = public_root / "academy-update-failed-test"
    private_failed = private_root / "academy-update-private-failed-test"
    public_live.rename(public_failed)
    private_live.rename(private_failed)

    assert not public_live.exists()
    assert not private_live.exists()
    assert (public_failed / "index.html").is_file()
    assert (private_failed / "config.php").is_file()


def test_package_guide(root: Path) -> None:
    guide = root / "ACADEMY-STAGING-CPANEL-SETUP.md"
    assert guide.is_file(), "Staging guide is required"
    content = guide.read_text(encoding="utf-8")
    for required in (
        "Mandatory pre-deployment backup",
        "Rollback / restore procedure",
        "academy-update-private-failed",
        "first-install rollback",
    ):
        assert required.lower() in content.lower(), f"Rollback guide missing: {required}"


def main() -> None:
    with TemporaryDirectory(prefix="academy-staging-rollback-") as temp:
        root = Path(temp)
        test_upgrade_rollback(root)
        test_first_install_rollback(root)
        test_package_guide(Path.cwd())
    print("PASS: upgrade rollback restores prior public/private staging contents and preserves failed folders.")
    print("PASS: first-install rollback parks failed folders and leaves no active staging paths.")
    print("PASS: cPanel staging package guide contains mandatory backup and restore instructions.")


if __name__ == "__main__":
    main()
