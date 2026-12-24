#!/usr/bin/env bash
# Fill packages/kuusi-vscode/app with JupyterLite + Kuusi. Needs what build-demo.sh needs.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
rm -rf "$HERE/app"
bash "$HERE/../../scripts/build-demo.sh" "$HERE/app"
mkdir -p "$HERE/app/extensions/kuusi-vscode-bridge"
cp "$HERE/bridge/remoteEntry.js" "$HERE/app/extensions/kuusi-vscode-bridge/"
