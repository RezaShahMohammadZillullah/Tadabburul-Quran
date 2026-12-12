# Tadabburul Quran — Local Bangla Audio Splitter

This toolkit extracts the spoken Bangla translation segments from your `all-114.zip` (or streams them online), aligns every verse 1:1 with Quran ayah boundaries, trims and joins only the Bangla portions with 280 ms pauses (`< 25 MB` per MP3), and generates:

- `output/XXX_bn.mp3` (24 kHz mono MP3, auto-scaled bitrate 64k -> 32k if needed to stay under 25 MB)
- `output/XXX_timestamps.json` (verse-level `bnStartMs` / `bnEndMs` & `origStartMs` / `origEndMs`)
- `output/demo-data.json` (complete 114-Surah metadata + timestamps for the app)
- `output/batches/bn-batch-*.zip` (grouped ZIP archives ready to upload)
- `output/report.txt` (per-Surah verification summary & any outlier warnings)

---

## 1. One-Time Setup on Your PC

1. **Install Python 3.10+** (if not installed):
   - Windows: Download from https://www.python.org/downloads/ and check **"Add python.exe to PATH"**.
   - macOS: `brew install python`
2. **Install FFmpeg**:
   - Windows (CMD / PowerShell): `winget install Gyan.FFmpeg` (then reopen terminal)
   - macOS: `brew install ffmpeg`
   - Ubuntu/Debian: `sudo apt-get install -y ffmpeg`

---

## 2. How to Run (Windows / macOS / Linux)

1. Extract this folder anywhere on your PC.
2. Open the extracted `bn-audio-splitter` folder in **File Explorer**, click the address bar, type `cmd`, and press **Enter** (on Mac/Linux, `cd` into the folder in Terminal).
3. Run:
   ```bash
   python split_bn_audio.py
   ```
   - It automatically checks your `Downloads`, `Desktop`, or current folder for `all-114.zip`. If not found there, a **File Picker dialog** pops up so you can select your `all-114.zip` file (or click Cancel to stream online).
   - It automatically installs `numpy` (first run only) for 20x speed, processes the **93 remaining Surahs** (`5, 6, 21–35, 37–55, 57–66, 68–114`), merges the pre-bundled timestamps for the 21 completed Surahs into `output/demo-data.json`, and builds `output/batches/*.zip`.

### Optional Examples
```bash
# Pass the path to all-114.zip directly:
python split_bn_audio.py --input "C:\Path\To\all-114.zip"

# Process only specific Surahs or batches:
python split_bn_audio.py --surahs 5,6
python split_bn_audio.py --surahs 21-40

# Re-process Surahs even if output files already exist:
python split_bn_audio.py --force
```

If interrupted anytime, run the command again — completed Surahs in `output/` are skipped automatically unless `--force` is passed.

---

## 3. Uploading After Processing

1. Check `output/report.txt` (and spot-check any Surah flagged with `outliers=[...]`).
2. Upload all `output/XXX_bn.mp3` files to:
   `https://www.vartexengg.com/test/Projects/bn-audio/`
3. Share `output/demo-data.json` (and `output/XXX_timestamps.json`) back so we can wire all 114 Surahs into the main app.
