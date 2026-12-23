# Kuusi install/dev scripts — optional Python/Jupyter pin.
#
# This file is committed and also runs in CI, so do not put a path in it.
# By default nothing is pinned: the scripts use the `jupyter` on your PATH and
# the Python that runs it.
#
# To pin an environment on your machine, create scripts/kuusi-env.local.sh
# (git-ignored) with:
#   export KUUSI_PYTHON="${KUUSI_PYTHON:-/path/to/env/bin/python}"
#   export KUUSI_JUPYTER="${KUUSI_JUPYTER:-/path/to/env/bin/jupyter}"
#
# To override for one command:
#   KUUSI_PYTHON=... KUUSI_JUPYTER=... npm run jlab:install

_kuusi_env_local="$(dirname "${BASH_SOURCE[0]}")/kuusi-env.local.sh"
if [[ -f "$_kuusi_env_local" ]]; then
  # shellcheck source=/dev/null
  source "$_kuusi_env_local"
fi
