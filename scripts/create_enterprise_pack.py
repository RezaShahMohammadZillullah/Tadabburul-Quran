#!/usr/bin/env python3
"""Builds a dedicated VITE_EDITION=enterprise bundle and packages the 4-Panel Hifz Academy Local Installer ZIP packs."""

import os
import shutil
import subprocess
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
ENTERPRISE_DIST_DIR = ROOT / "dist-enterprise"
PUBLIC_DOWNLOADS = ROOT / "public" / "downloads"
DIST_DOWNLOADS = DIST_DIR / "downloads"
PACK_NAMES = (
    "tadabburul-quran-enterprise-academy-local.zip",
    "tadabbur-hifz-demo-installer.zip",
)

SERVER_START_MJS = r'''#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DIR = path.join(__dirname, 'app');
const BASE_PORT = Number(process.env.PORT || 3250);

const MIME = {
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
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const openBrowser = (url) => {
  if (process.platform === 'win32') {
    try {
      const child = spawn('cmd.exe', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      return;
    } catch {
      exec(`powershell -NoProfile -Command "Start-Process '${url}'"`, () => {});
      return;
    }
  }
  const cmd = process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
};

if (!fs.existsSync(APP_DIR)) {
  console.error('Error: app/ folder not found next to server-start.mjs.');
  process.exit(1);
}

// Self-unregistering SW so localhost browser cache NEVER serves an older build
const KILL_SW_JS = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
    } catch {}
    const clientsList = await self.clients.matchAll({ type: 'window' });
    for (const c of clientsList) { c.navigate(c.url); }
  })());
});
`;

const createStaticServer = () =>
  http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
    if (urlPath === '/sw.js' || urlPath === '/registerSW.js') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      });
      res.end(KILL_SW_JS);
      return;
    }
    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, edition: 'enterprise', mode: 'local-zero-dependency' }));
      return;
    }
    if (urlPath.startsWith('/api/')) {
      res.writeHead(404, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: false, staticLocalMode: true }));
      return;
    }

    let filePath = path.join(APP_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
    if (!filePath.startsWith(APP_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const candidateIndex = path.join(filePath, 'index.html');
      if (fs.existsSync(candidateIndex)) {
        filePath = candidateIndex;
      } else if (!path.extname(filePath)) {
        filePath = path.join(APP_DIR, 'index.html');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    const stat = fs.statSync(filePath);
    const contentType = MIME[ext] || 'application/octet-stream';
    const cacheControl =
      ext === '.html' || ext === '.js' || ext === '.css' || ext === '.webmanifest'
        ? 'no-store, no-cache, must-revalidate'
        : 'public, max-age=3600';

    const range = req.headers.range;
    if (range && stat.size > 0) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
        if (start <= end && start < stat.size) {
          res.writeHead(206, {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': cacheControl,
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
    });
    fs.createReadStream(filePath).pipe(res);
  });

const startOnAvailablePort = (port) => {
  const server = createStaticServer();
  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && port < BASE_PORT + 30) {
      startOnAvailablePort(port + 1);
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });

  server.listen(port, '127.0.0.1', () => {
    const demoUrl = `http://127.0.0.1:${port}/?demo=hifz`;
    console.log('');
    console.log('==============================================================');
    console.log('  Tadabbur Hifz Connect - 4-Panel Enterprise Academy');
    console.log('  Crafted by Vartex Engineering (vartexengg.com)');
    console.log('==============================================================');
    console.log('  Hifz Academy URL: ' + demoUrl);
    console.log('  Panels          : Student (20%/50%/100% Off), Ustad, Principal, Vartex Admin');
    console.log('  Keep this window open while presenting. Press Ctrl+C to stop.');
    console.log('==============================================================');
    console.log('');
    setTimeout(() => openBrowser(demoUrl), 300);
  });
};

startOnAvailablePort(BASE_PORT);
'''

START_HIFZ_DEMO_BAT = r'''@echo off
setlocal
title Tadabbur Hifz Connect Demo - 4-Panel Enterprise (Vartex Engineering)
cd /d "%~dp0"
echo Launching 4-Panel Tadabbur Hifz Connect Enterprise Academy (Student 20%%/50%%/100%% Off, Ustad, Principal, Vartex Admin)...
echo.
where node >nul 2>nul
if %errorlevel%==0 (
  node server-start.mjs --demo
  if errorlevel 1 (
    echo.
    echo Server exited with an error. Please check the message above.
    pause
  )
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:3250/?demo=hifz"
  python -m http.server 3250 --directory app
  if errorlevel 1 pause
  goto :eof
)
echo Node.js or Python is required to run the local launcher.
echo Opening https://nodejs.org/en/download so you can install Node.js LTS...
start "" "https://nodejs.org/en/download"
pause
'''

START_WINDOWS_BAT = r'''@echo off
setlocal
title Tadabburul Quran + Hifz Connect Enterprise Edition (Vartex Engineering)
cd /d "%~dp0"
call "%~dp0START-HIFZ-DEMO.bat"
'''

INSTALL_AND_RUN_WINDOWS_BAT = r'''@echo off
setlocal
title Install Shortcuts ^& Run 4-Panel Tadabbur Hifz Academy (Vartex Engineering)
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desk = [Environment]::GetFolderPath('Desktop'); $s1 = $ws.CreateShortcut((Join-Path $desk 'Tadabbur Hifz Demo.lnk')); $s1.TargetPath = '%~dp0START-HIFZ-DEMO.bat'; $s1.WorkingDirectory = '%~dp0'; if (Test-Path '%~dp0app\favicon.ico') { $s1.IconLocation = '%~dp0app\favicon.ico' }; $s1.Save(); $s2 = $ws.CreateShortcut((Join-Path $desk 'Tadabburul Quran Enterprise.lnk')); $s2.TargetPath = '%~dp0START-WINDOWS.bat'; $s2.WorkingDirectory = '%~dp0'; if (Test-Path '%~dp0app\favicon.ico') { $s2.IconLocation = '%~dp0app\favicon.ico' }; $s2.Save()" >nul 2>nul
if %errorlevel%==0 (
  echo [+] Desktop shortcuts updated: "Tadabbur Hifz Demo" ^& "Tadabburul Quran Enterprise"
  echo.
)

call "%~dp0START-HIFZ-DEMO.bat"
'''

CREATE_DESKTOP_SHORTCUT_BAT = r'''@echo off
setlocal
cd /d "%~dp0"
echo Creating Desktop shortcuts for Tadabbur Hifz Connect Enterprise Academy...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desk = [Environment]::GetFolderPath('Desktop'); " ^
  "$s1 = $ws.CreateShortcut((Join-Path $desk 'Tadabbur Hifz Demo.lnk')); " ^
  "$s1.TargetPath = '%~dp0START-HIFZ-DEMO.bat'; " ^
  "$s1.WorkingDirectory = '%~dp0'; " ^
  "if (Test-Path '%~dp0app\favicon.ico') { $s1.IconLocation = '%~dp0app\favicon.ico' }; " ^
  "$s1.Save(); " ^
  "$s2 = $ws.CreateShortcut((Join-Path $desk 'Tadabburul Quran Enterprise.lnk')); " ^
  "$s2.TargetPath = '%~dp0START-WINDOWS.bat'; " ^
  "$s2.WorkingDirectory = '%~dp0'; " ^
  "if (Test-Path '%~dp0app\favicon.ico') { $s2.IconLocation = '%~dp0app\favicon.ico' }; " ^
  "$s2.Save();"
echo Done! Desktop shortcuts created: "Tadabbur Hifz Demo" & "Tadabburul Quran Enterprise".
pause
'''

START_MAC_LINUX_SH = r'''#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
TARGET_URL="http://127.0.0.1:3250/?demo=hifz"
if command -v node >/dev/null 2>&1; then
  node server-start.mjs --demo
elif command -v python3 >/dev/null 2>&1; then
  (sleep 1 && (open "$TARGET_URL" 2>/dev/null || xdg-open "$TARGET_URL" 2>/dev/null || true)) &
  python3 -m http.server 3250 --directory app
else
  echo "Please install Node.js or Python 3, or upload the 'app/' folder to an isolated cPanel subdomain."
  exit 1
fi
'''

README_INSTALL = """Tadabburul Quran Enterprise Edition (4-Panel Tadabbur Hifz Connect)
Crafted by Vartex Engineering (https://tadabbur.vartexengg.com · https://vartexengg.com)
======================================================================================

IMPORTANT GUARANTEE:
1. Opens DIRECTLY into the 4-Panel Enterprise Hifz Academy (Student, Ustad, Principal, Vartex Admin)
   on a dedicated zero-cache local port (http://127.0.0.1:3250/?demo=hifz).
2. NEVER touches, overwrites, or risks your live production website (tadabbur.vartexengg.com).

What is included in Enterprise Edition?
- 4-Panel Tadabbur Hifz Connect:
  1) Student Panel (35 students, New Sabak / Sabaki / Amukhta + 20% / 50% / 100% Off Blur Exam + 4-sec Peek + Audio Recorder)
  2) Ustad Panel (5 batches, Tap-to-Mark Red/Yellow Words, 0-10 Slider Grading, Auto-Advance Sabak, Instant Live Audio Class)
  3) Principal Panel (Silent Hidden Observer for 5 batches, Google Drive vs Vartex Server toggle, Cascade Directives, CSV Report)
  4) Vartex Admin Panel (Server Auto-Delete 24/48/72h, 1-100 School Storage Scaling, Presentation Mode Toggle)
- Full Tadabburul Quran Software (114 Surahs, Word-by-Word Audio, Tafsir, Qibla, Hijri 1 Rajab 1448 Auto-Sync, Prayer Times)

How to Run on Windows Laptop:
1. Extract ALL files from this ZIP into a fresh folder (e.g. Desktop\\TadabburHifzEnterprise).
2. Double-click "INSTALL-AND-RUN-WINDOWS.bat" or "START-HIFZ-DEMO.bat".
3. Your browser opens directly into the 4-panel Enterprise Hifz Academy!
   (Click "মূল অ্যাপ" anytime to preview the Quran/Prayer app, and click "হিফজ একাডেমি ডেমো" to return.)
"""


def write_executable_text(zf: zipfile.ZipFile, arcname: str, content: str) -> None:
    info = zipfile.ZipInfo(arcname, date_time=time.localtime(time.time())[:6])
    info.create_system = 3
    info.external_attr = 0o755 << 16
    zf.writestr(info, content.encode("utf-8"))


def build_enterprise_bundle() -> Path:
    if ENTERPRISE_DIST_DIR.exists():
        shutil.rmtree(ENTERPRISE_DIST_DIR)
    env = os.environ.copy()
    env["VITE_EDITION"] = "enterprise"
    subprocess.run(
        ["npx", "vite", "build", "--mode", "enterprise", "--outDir", str(ENTERPRISE_DIST_DIR)],
        cwd=str(ROOT),
        env=env,
        check=True,
    )
    return ENTERPRISE_DIST_DIR


def build_enterprise_packs() -> None:
    src_dist = build_enterprise_bundle()

    PUBLIC_DOWNLOADS.mkdir(parents=True, exist_ok=True)
    if DIST_DIR.exists():
        DIST_DOWNLOADS.mkdir(parents=True, exist_ok=True)

    primary_zip = PUBLIC_DOWNLOADS / PACK_NAMES[0]

    with zipfile.ZipFile(primary_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for root_str, _, files in os.walk(src_dist):
            root_path = Path(root_str)
            rel_dir = root_path.relative_to(src_dist)
            if rel_dir.parts and (
                rel_dir.parts[0] == "downloads"
                or rel_dir.parts[:2] == ("assets", "aistudio")
            ):
                continue
            for file_name in sorted(files):
                if file_name.endswith(".zip"):
                    continue
                full_path = root_path / file_name
                arc_path = Path("app") / rel_dir / file_name
                zf.write(full_path, arc_path.as_posix())

        roadmap_file = ROOT / "public" / "Tadabburul-Quran-Feature-Roadmap-Summary.md"
        if roadmap_file.is_file():
            zf.write(roadmap_file, "Tadabburul-Quran-Feature-Roadmap-Summary.md")

        zf.writestr("server-start.mjs", SERVER_START_MJS)
        zf.writestr("START-HIFZ-DEMO.bat", START_HIFZ_DEMO_BAT.replace("\n", "\r\n"))
        zf.writestr("START-WINDOWS.bat", START_WINDOWS_BAT.replace("\n", "\r\n"))
        zf.writestr(
            "INSTALL-AND-RUN-WINDOWS.bat",
            INSTALL_AND_RUN_WINDOWS_BAT.replace("\n", "\r\n"),
        )
        zf.writestr(
            "CREATE-DESKTOP-SHORTCUT.bat",
            CREATE_DESKTOP_SHORTCUT_BAT.replace("\n", "\r\n"),
        )
        write_executable_text(zf, "START-MAC-LINUX.sh", START_MAC_LINUX_SH)
        zf.writestr("README-INSTALL.txt", README_INSTALL)

    shutil.rmtree(src_dist, ignore_errors=True)

    secondary_zip = PUBLIC_DOWNLOADS / PACK_NAMES[1]
    shutil.copy2(primary_zip, secondary_zip)
    if DIST_DIR.exists():
        for name in PACK_NAMES:
            shutil.copy2(primary_zip, DIST_DOWNLOADS / name)
    for name in PACK_NAMES:
        print(f"Created {PUBLIC_DOWNLOADS / name} ({primary_zip.stat().st_size / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    build_enterprise_packs()
