#!/usr/bin/env bash
# Renders the real coaching shell in jsdom (bn + en) and fails if madrasa/Quran text is visible.
# Usage: bash scripts/coaching-smoke/smoke.sh   (needs network once, to install jsdom into a temp dir)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
( cd "$TMP" && npm init -y >/dev/null 2>&1 && npm i jsdom --no-audit --no-fund >/dev/null 2>&1 )
cat > "$TMP/entry.tsx" <<EOT
import React from 'react';
import { createRoot } from 'react-dom/client';
import CoachingApp from '$ROOT/src/CoachingApp';
createRoot(document.getElementById('root')!).render(<CoachingApp />);
EOT
cd "$ROOT"
R="$ROOT/node_modules"
ENVJSON='{"MODE":"coaching","BASE_URL":"/","DEV":false,"PROD":true,"VITE_INSTITUTION_NAME_BN":"উত্তরণ কোচিং","VITE_INSTITUTION_NAME_EN":"Uttoron Coaching"}'
npx esbuild "$TMP/entry.tsx" --bundle --platform=browser --format=iife "--define:import.meta.env=$ENVJSON" \
  --define:process.env.NODE_ENV='"production"' --alias:react="$R/react" --alias:react-dom="$R/react-dom" \
  --jsx=automatic --loader:.png=dataurl --loader:.jpg=dataurl --loader:.svg=dataurl --log-level=error --outfile="$TMP/bundle.js"
cp scripts/coaching-smoke/run.cjs "$TMP/run.cjs"
sed -i "s#/tmp/smoke/bundle.js#$TMP/bundle.js#" "$TMP/run.cjs"
fail=0
for lang in bn en; do
  out="$(cd "$TMP" && node run.cjs $lang)"
  echo "$out" | grep -E "^(LANG|MADRASA|errors)"
  echo "$out" | grep -q 'LEFTOVERS IN VISIBLE TEXT: \[\]' || fail=1
  echo "$out" | grep -q '^errors: \[\]' || fail=1
done
[ "$fail" = 0 ] && echo "SMOKE OK" || { echo "SMOKE FAILED"; exit 1; }
