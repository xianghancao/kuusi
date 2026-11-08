# Kuusi install/dev scripts — optional Python/Jupyter pin.
#
# Pin to the local conda env `py311` (Python 3.11). Kuusi AI needs
# agent-client-protocol, which requires Python ≥ 3.10 — the base Anaconda
# Python 3.9 cannot run it.
#
# Override for one command:
#   KUUSI_PYTHON=... KUUSI_JUPYTER=... npm run jlab:install

export KUUSI_PYTHON="/Users/hans/opt/anaconda3/envs/py311/bin/python"
export KUUSI_JUPYTER="/Users/hans/opt/anaconda3/envs/py311/bin/jupyter"
