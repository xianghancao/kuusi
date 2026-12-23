#!/usr/bin/env bash
# Assemble what GitHub Pages serves: website/ plus the demo under demo/.
# Usage: scripts/build-site.sh OUTPUT_DIR   (see build-demo.sh for what it needs)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT_DIR="${1:?usage: scripts/build-site.sh OUTPUT_DIR}"
mkdir -p "$OUTPUT_DIR"
OUTPUT_DIR="$(cd "$OUTPUT_DIR" && pwd)"
if [[ -n "$(ls -A "$OUTPUT_DIR")" ]]; then
  echo "ERROR: $OUTPUT_DIR is not empty" >&2
  exit 1
fi

cp "$ROOT_DIR/website/index.html" "$ROOT_DIR/website/styles.css" "$OUTPUT_DIR/"

# The page uses images from docs/, which is outside the published folder: copy
# the ones it names and point the page at the copies.
grep -o '\.\./docs/assets/[^"]*' "$ROOT_DIR/website/index.html" | sort -u |
  while IFS= read -r ref; do
    target="$OUTPUT_DIR/assets/${ref#../docs/assets/}"
    mkdir -p "$(dirname "$target")"
    cp "$ROOT_DIR/${ref#../}" "$target"
  done
sed 's#\.\./docs/assets/#assets/#g' "$ROOT_DIR/website/index.html" \
  >"$OUTPUT_DIR/index.html"

bash "$ROOT_DIR/scripts/build-demo.sh" "$OUTPUT_DIR/demo"
echo "==> Site built in $OUTPUT_DIR"
