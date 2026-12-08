# Kuusi install/dev scripts — optional Python/Jupyter pin.
#
# Pin to the local conda base env, which already has jupyterlab-kuusi and
# agent-client-protocol installed.
#
# Override for one command:
#   KUUSI_PYTHON=... KUUSI_JUPYTER=... npm run jlab:install

export KUUSI_PYTHON="/opt/miniconda3/bin/python"
export KUUSI_JUPYTER="/opt/miniconda3/bin/jupyter"
