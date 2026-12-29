#!/usr/bin/env bash
# Fill packages/kuusi-vscode/app with JupyterLite + Kuusi and bundle the backend
# of Kuusi AI. Needs what build-demo.sh needs.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The oldest VS Code we support runs Node 20.
(cd "$HERE/../kuusi-ai-server" && npx esbuild src/index.ts --bundle --platform=node \
  --format=cjs --target=node20 --legal-comments=none --log-level=warning --outfile="$HERE/ai-server.js")
for package in @agentclientprotocol/sdk fflate zod; do
  printf '\n=== %s ===\n\n' "$package"
  cat "$HERE/../../node_modules/$package/LICENSE"
done > "$HERE/ai-server.LICENSES.txt"

rm -rf "$HERE/app"
bash "$HERE/../../scripts/build-demo.sh" "$HERE/app"
mkdir -p "$HERE/app/extensions/kuusi-vscode-bridge"
cp "$HERE/bridge/remoteEntry.js" "$HERE/app/extensions/kuusi-vscode-bridge/"
