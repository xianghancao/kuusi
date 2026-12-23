#!/usr/bin/env bash
# Python unit tests of the Kuusi AI backend. Needs pytest and pytest-asyncio
# (`pip install pytest pytest-asyncio`) next to the package's own dependencies.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/jupyter-tools.sh
source "$ROOT_DIR/scripts/lib/jupyter-tools.sh"

cd "$ROOT_DIR/packages/jupyterlab-kuusi"
exec "$(kuusi_resolve_python)" -m pytest "$@"
