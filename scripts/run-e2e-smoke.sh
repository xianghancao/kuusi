#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/jupyter-tools.sh
source "$ROOT_DIR/scripts/lib/jupyter-tools.sh"

kuusi_require_commands

PORT="${KUUSI_E2E_PORT:-18888}"
TOKEN="${KUUSI_E2E_TOKEN:-kuusi-e2e-token}"
LOG_FILE="${KUUSI_E2E_LOG:-/tmp/kuusi-e2e-jupyter.log}"
PID_FILE="${KUUSI_E2E_PID:-/tmp/kuusi-e2e-jupyter.pid}"

cd "$ROOT_DIR"

# Read the list first: `… | grep -q` stops early, which `pipefail` reports as a failure.
extensions="$("$KUUSI_JUPYTER" labextension list 2>&1)"
if ! grep -qi kuusi <<<"$extensions"; then
  echo "ERROR: jupyterlab-kuusi is not installed. Run: npm run jlab:install" >&2
  exit 1
fi
# A dependency range in package.json that this JupyterLab does not satisfy.
if grep -q "is not compatible with the current JupyterLab" \
  <<<"$("$KUUSI_JUPYTER" labextension list --verbose 2>&1 | grep -i kuusi)"; then
  echo "ERROR: JupyterLab reports jupyterlab-kuusi as incompatible:" >&2
  "$KUUSI_JUPYTER" labextension list --verbose >&2
  exit 1
fi

# CI has just built and installed the extension, so it skips this.
if [[ "${KUUSI_E2E_SKIP_BUILD:-0}" != "1" ]]; then
  echo "==> Building extension artifacts"
  npm run build:extension
fi

if ! node -e "import('playwright')" >/dev/null 2>&1; then
  echo "ERROR: playwright is not installed. Run: npm install" >&2
  exit 1
fi

# Does nothing when the browser is already there.
npx playwright install chromium

# Never the real settings or files: Lab writes to all of these.
WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/kuusi-e2e-files.XXXXXX")"
mkdir -p "$WORK_DIR/files"
cp "$ROOT_DIR/examples/example.ipynb" "$WORK_DIR/files/"
for name in map-editor map-node map-both cells-editor cells-cell cells-both; do
  printf '# Test\n\n## Alpha\n\nbody\n' >"$WORK_DIR/files/$name.md"
done
mkdir -p "$WORK_DIR/settings/jupyterlab-kuusi"
echo '{"enabledViews": ["article", "mindmap", "slides", "card", "cells"]}' \
  >"$WORK_DIR/settings/jupyterlab-kuusi/default-openers.jupyterlab-settings"
export JUPYTERLAB_SETTINGS_DIR="$WORK_DIR/settings"
export JUPYTERLAB_WORKSPACES_DIR="$WORK_DIR/workspaces"

cleanup() {
  if [[ -f "$PID_FILE" ]]; then
    kill "$(cat "$PID_FILE")" 2>/dev/null || true
    rm -f "$PID_FILE"
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT INT TERM

if lsof -i ":$PORT" >/dev/null 2>&1; then
  echo "ERROR: port $PORT is already in use. Set KUUSI_E2E_PORT to another value." >&2
  exit 1
fi

echo "==> Starting JupyterLab on port $PORT"
"$KUUSI_JUPYTER" lab \
  --no-browser \
  --port="$PORT" \
  --IdentityProvider.token="$TOKEN" \
  --ServerApp.root_dir="$WORK_DIR/files" \
  --ServerApp.address=127.0.0.1 \
  >"$LOG_FILE" 2>&1 &
echo $! >"$PID_FILE"

ready=0
for _ in $(seq 1 90); do
  if curl -sf "http://127.0.0.1:$PORT/lab?token=$TOKEN" >/dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
    echo "ERROR: JupyterLab exited before becoming ready. Log:" >&2
    tail -n 40 "$LOG_FILE" >&2 || true
    exit 1
  fi
  sleep 1
done

if [[ "$ready" -ne 1 ]]; then
  echo "ERROR: timed out waiting for JupyterLab on port $PORT" >&2
  tail -n 40 "$LOG_FILE" >&2 || true
  exit 1
fi

export KUUSI_E2E_URL="http://127.0.0.1:$PORT"
export KUUSI_E2E_TOKEN="$TOKEN"

echo "==> Running JupyterLab smoke E2E"
node "$ROOT_DIR/e2e/jupyterlab-smoke.mjs"

echo "==> Typing in Markdown files with a view open"
node "$ROOT_DIR/e2e/markdown-typing.mjs"
