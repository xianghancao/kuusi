#!/usr/bin/env bash
# Build the browser-only Kuusi demo (JupyterLite: static files, no server and no
# kernel). Usage: scripts/build-demo.sh OUTPUT_DIR
#
# Needs `pip install "jupyterlite-core[lab]" jupyter-server` in the environment
# whose `jupyter` is used, and a release build of the extension
# (`npm run build:release`).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/jupyter-tools.sh
source "$ROOT_DIR/scripts/lib/jupyter-tools.sh"

OUTPUT_DIR="${1:?usage: scripts/build-demo.sh OUTPUT_DIR}"
mkdir -p "$OUTPUT_DIR"
OUTPUT_DIR="$(cd "$OUTPUT_DIR" && pwd)"
if [[ -n "$(ls -A "$OUTPUT_DIR")" ]]; then
  echo "ERROR: $OUTPUT_DIR is not empty" >&2
  exit 1
fi

EXTENSION_DIR="$ROOT_DIR/packages/jupyterlab-kuusi/jupyterlab_kuusi/labextension"
if [[ ! -f "$EXTENSION_DIR/static/style.js" ]]; then
  echo "ERROR: extension is not built. Run: npm run build:release" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/kuusi-demo.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT

cp "$ROOT_DIR"/demo/*.json "$WORK_DIR/"
mkdir -p "$WORK_DIR/files/assets"
cp "$ROOT_DIR/docs/assets/kuusi-logo.svg" "$WORK_DIR/files/assets/"
cp "$ROOT_DIR/examples/slides-deck.md" "$WORK_DIR/files/"
# The demo has the notebook at its root, next to assets/.
sed 's#\.\./docs/assets/#assets/#g' "$ROOT_DIR/examples/example.ipynb" \
  >"$WORK_DIR/files/example.ipynb"

cat >"$WORK_DIR/jupyter_lite_config.json" <<JSON
{
  "LiteBuildConfig": {
    "apps": ["lab"],
    "contents": ["files"],
    "federated_extensions": ["$EXTENSION_DIR"],
    "ignore_sys_prefix": ["federated_extensions"],
    "no_sourcemaps": true,
    "no_unused_shared_packages": true,
    "output_dir": "$OUTPUT_DIR"
  }
}
JSON

JUPYTER="$(kuusi_resolve_jupyter)"
cd "$WORK_DIR"
"$JUPYTER" lite build

echo "==> Demo built in $OUTPUT_DIR"
