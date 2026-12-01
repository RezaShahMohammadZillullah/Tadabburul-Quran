#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "=================================================="
echo " Tadabburul Quran - Bangla Audio Splitter"
echo "=================================================="

if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERROR] python3 is not installed."
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[ERROR] ffmpeg is not installed."
  echo "  macOS:  brew install ffmpeg"
  echo "  Ubuntu: sudo apt-get install -y ffmpeg"
  exit 1
fi

if ! python3 -c "import numpy" >/dev/null 2>&1; then
  echo "Installing numpy for faster processing..."
  python3 -m pip install --quiet numpy || true
fi

python3 split_bn_audio.py --preset missing --workers 4 --build-demo-json --make-zips "$@"
echo ""
echo "Done! Check output/report.txt and output/batches/"
