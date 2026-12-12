#!/usr/bin/env python3
"""Packages the Enterprise / Hifz Academy Local Installer ZIP pack."""

import os
import shutil
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
PUBLIC_DOWNLOADS = ROOT / "public" / "downloads"
DIST_DOWNLOADS = DIST_DIR / "downloads"
PACK_NAME = "tadabburul-quran-enterprise-academy-local.zip"

START_LOCAL_MJS = r'''#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_ROOT = path.join(__dirname, 'web-dist');
const PORT = Number(process.env.PORT || 3000);
const TARGET_URL = `http://localhost:${PORT}/?edition=enterprise`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function openBrowser(url) {
  const platform = process.platform;
  const cmd =
    platform === 'win32'
      ? `start "" "${url}"`
      : platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {
    // Ignore errors on headless systems
  });
}

if (!fs.existsSync(DIST_ROOT)) {
  console.error('Error: web-dist/ folder not found next to start-local.mjs.');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  const cleanUrl = rawUrl.split('?')[0].split('#')[0];

  if (cleanUrl === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, mode: 'local-zero-dependency' }));
    return;
  }

  if (cleanUrl === '/api/hifz-tajweed') {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: false,
        fallback: true,
        error: 'Running in offline-safe zero-dependency mode. Offline Hifz evaluation remains active.',
      })
    );
    return;
  }

  let safeRelPath = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
  if (!safeRelPath) safeRelPath = 'index.html';

  const resolvedPath = path.resolve(DIST_ROOT, safeRelPath);
  if (!resolvedPath.startsWith(DIST_ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let targetFile = resolvedPath;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    const ext = path.extname(targetFile);
    if (!ext) {
      targetFile = path.join(DIST_ROOT, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(targetFile).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('==============================================================');
  console.log('  Tadabburul Quran - Enterprise & Hifz Academy Local Edition');
  console.log('  Crafted by Vartex Engineering (vartexengg.com)');
  console.log('==============================================================');
  console.log(`  App running at: ${TARGET_URL}`);
  console.log('  Mode: Offline-safe Local Server (Zero npm install required)');
  console.log('  Press Ctrl+C to stop the server.');
  console.log('');
  if (process.argv.includes('--open')) {
    openBrowser(TARGET_URL);
  }
});
'''

WINDOWS_BAT = r'''@echo off
title Tadabburul Quran - Enterprise Academy Local Server
echo.
echo ==============================================================
echo   Tadabburul Quran - Enterprise ^& Hifz Academy Local Edition
echo   Crafted by Vartex Engineering (vartexengg.com)
echo ==============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [!] Node.js is not installed on this computer.
  echo     Please download and install Node.js LTS from:
  echo     https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if exist "node_modules" if exist ".env" (
  echo [*] Full-stack AI Tajweed environment detected. Starting Express server...
  start "" "http://localhost:3000/?edition=enterprise"
  call npm start
  goto :eof
)

echo [*] Starting instant zero-dependency local Academy edition...
echo     (Offline 3-Stage Hifz Scoring + Academy Demo work with zero setup)
echo.
node start-local.mjs --open
pause
'''

UNIX_SH = r'''#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo ""
echo "=============================================================="
echo "  Tadabburul Quran - Enterprise & Hifz Academy Local Edition"
echo "  Crafted by Vartex Engineering (vartexengg.com)"
echo "=============================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js is not installed."
  echo "    Please install Node.js 20+ from https://nodejs.org/"
  exit 1
fi

if [ -d "node_modules" ] && [ -f ".env" ]; then
  echo "[*] Full-stack AI Tajweed environment detected. Starting Express server..."
  (sleep 2 && (open "http://localhost:3000/?edition=enterprise" >/dev/null 2>&1 || xdg-open "http://localhost:3000/?edition=enterprise" >/dev/null 2>&1 || true)) &
  npm start
else
  echo "[*] Starting instant zero-dependency local Academy edition..."
  node start-local.mjs --open
fi
'''

ENTERPRISE_README = """# Tadabburul Quran — Enterprise & Hifz Academy Local Edition
Crafted by **Vartex Engineering** (`https://tadabbur.vartexengg.com` · `https://vartexengg.com`)

This self-contained package lets you run and demonstrate the **Hifz Academy & 3-Stage Memorization Scoring Edition** locally on your computer without touching or risking your live cPanel website.

---

## Option A: Instant 1-Click Local Launch (Zero `npm install` Needed)
**Prerequisite:** Node.js 18+ installed (`https://nodejs.org/`).

1. Extract this ZIP archive into any folder on your computer.
2. **Windows:** Double-click `INSTALL-AND-RUN-WINDOWS.bat`.
   **macOS / Linux:** Run `./install-and-run-mac-linux.sh` (or `node start-local.mjs --open`).
3. Your browser will automatically open `http://localhost:3000/?edition=enterprise` with:
   - Interactive **Hifz Academy Roster Demo** (including student `শরিফুজ্জামান`, 3-Stage `8 + 2` scores, Sabak verification, and CSV export)
   - **3-Stage Hifz Scoring** (`সহজ` Easy, `মাঝারি` Medium, `প্রফেশনাল` Pro)
   - **Offline-Safe Voice Capture & Local Review** + **Optional Floating Voice Control**

---

## Internet during a demonstration
The Academy roster, Hifz screens and prayer times open from this laptop. Quran text, and recitation audio that was not downloaded earlier, come from online Quran services, so keep an internet connection on.
The Academy roster holds sample students for demonstration only.
Live AI Tajweed feedback is not part of this installer; it needs the full source package and a Gemini API key.

---

## Included Reference Document
- `Tadabburul-Quran-Feature-Roadmap-Summary.md` — Full English engineering summary covering implemented fixes, 3-stage Hifz scoring specification, cPanel zero-risk update/rollback SOP, and the Enterprise Academy & SaaS roadmap.
"""


def write_executable_text(zf: zipfile.ZipFile, arcname: str, content: str) -> None:
    info = zipfile.ZipInfo(arcname, date_time=time.localtime(time.time())[:6])
    info.create_system = 3  # Unix permissions
    info.external_attr = 0o755 << 16
    zf.writestr(info, content.encode("utf-8"))


def build_enterprise_pack() -> Path:
    if not DIST_DIR.exists():
        raise SystemExit("dist/ does not exist. Run `npm run build` first.")

    PUBLIC_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    out_zip = PUBLIC_DOWNLOADS / PACK_NAME

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for root_str, _, files in os.walk(DIST_DIR):
            root_path = Path(root_str)
            rel_dir = root_path.relative_to(DIST_DIR)
            if rel_dir.parts and (
                rel_dir.parts[0] == "downloads"
                or rel_dir.parts[:2] == ("assets", "aistudio")
            ):
                continue
            for file_name in sorted(files):
                if file_name.endswith(".zip"):
                    continue
                full_path = root_path / file_name
                arc_path = Path("web-dist") / rel_dir / file_name
                zf.write(full_path, arc_path.as_posix())

        for root_file in ("server.ts", "package.json", "tsconfig.json", ".env.example"):
            fpath = ROOT / root_file
            if fpath.is_file():
                zf.write(fpath, root_file)

        roadmap_file = ROOT / "public" / "Tadabburul-Quran-Feature-Roadmap-Summary.md"
        if roadmap_file.is_file():
            zf.write(roadmap_file, "Tadabburul-Quran-Feature-Roadmap-Summary.md")

        zf.writestr("start-local.mjs", START_LOCAL_MJS)
        zf.writestr("INSTALL-AND-RUN-WINDOWS.bat", WINDOWS_BAT.replace("\n", "\r\n"))
        write_executable_text(zf, "install-and-run-mac-linux.sh", UNIX_SH)
        zf.writestr("ENTERPRISE_DEMO_README.md", ENTERPRISE_README)

    DIST_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    shutil.copy2(out_zip, DIST_DOWNLOADS / PACK_NAME)
    print(f"Created {out_zip} ({out_zip.stat().st_size / (1024 * 1024):.2f} MB)")
    return out_zip


if __name__ == "__main__":
    build_enterprise_pack()
