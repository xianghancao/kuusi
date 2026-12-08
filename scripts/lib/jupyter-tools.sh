#!/usr/bin/env bash
# Shared helpers for Kuusi JupyterLab install/dev scripts.

_kuusi_lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$_kuusi_lib_dir/../kuusi-env.sh" ]]; then
  # shellcheck source=../kuusi-env.sh
  source "$_kuusi_lib_dir/../kuusi-env.sh"
fi

kuusi_resolve_python() {
  if [[ -n "${KUUSI_PYTHON:-}" ]]; then
    printf '%s\n' "$KUUSI_PYTHON"
    return 0
  fi

  if [[ -n "${CONDA_PYTHON:-}" ]]; then
    printf '%s\n' "$CONDA_PYTHON"
    return 0
  fi

  command -v python3 2>/dev/null || command -v python 2>/dev/null
}

kuusi_resolve_jupyter() {
  if [[ -n "${KUUSI_JUPYTER:-}" ]]; then
    printf '%s\n' "$KUUSI_JUPYTER"
    return 0
  fi

  if [[ -n "${CONDA_JUPYTER:-}" ]]; then
    printf '%s\n' "$CONDA_JUPYTER"
    return 0
  fi

  command -v jupyter 2>/dev/null
}

kuusi_require_commands() {
  KUUSI_JUPYTER="$(kuusi_resolve_jupyter)"

  # Prefer the Python that runs `jupyter` so pip list matches the Lab you start.
  # `jupyter` is a console script, not the interpreter — do not use `jupyter -c`.
  if [[ -z "${KUUSI_PYTHON:-}" && -n "$KUUSI_JUPYTER" && -x "$KUUSI_JUPYTER" ]]; then
    KUUSI_PYTHON="$(
      "$KUUSI_JUPYTER" troubleshoot 2>/dev/null \
        | awk '/^sys\.executable:/{print $2; exit}'
    )"
    if [[ -z "$KUUSI_PYTHON" || ! -x "$KUUSI_PYTHON" ]]; then
      # Same directory as jupyter (…/bin/jupyter → …/bin/python).
      local _jbin
      _jbin="$(cd "$(dirname "$KUUSI_JUPYTER")" && pwd)"
      if [[ -x "$_jbin/python" ]]; then
        KUUSI_PYTHON="$_jbin/python"
      elif [[ -x "$_jbin/python3" ]]; then
        KUUSI_PYTHON="$_jbin/python3"
      else
        KUUSI_PYTHON=""
      fi
    fi
  fi

  if [[ -z "${KUUSI_PYTHON:-}" ]]; then
    KUUSI_PYTHON="$(kuusi_resolve_python)"
  fi

  if [[ -z "$KUUSI_PYTHON" || ! -x "$KUUSI_PYTHON" ]]; then
    echo "ERROR: python not found. Activate your environment or set KUUSI_PYTHON." >&2
    exit 1
  fi

  if [[ -z "$KUUSI_JUPYTER" || ! -x "$KUUSI_JUPYTER" ]]; then
    echo "ERROR: jupyter not found. Install JupyterLab or set KUUSI_JUPYTER." >&2
    exit 1
  fi

  if ! command -v npm >/dev/null 2>&1; then
    echo "ERROR: npm not found. Install Node.js to build the extension." >&2
    exit 1
  fi
}

kuusi_fix_core_meta_package_json() {
  # @jupyterlab/builder reads a `package.json` in its `--core-path` dir for
  # JupyterLab's core singleton/dependency data, but newer jupyter_builder
  # (jupyterlab >=4.6) only ever hands it @jupyterlab/core-meta's directory,
  # whose own npm package.json (metadata, not core data) already exists there
  # — so jupyter_builder's copy-if-missing step silently keeps the wrong file
  # and the build fails with "Cannot read properties of undefined (reading
  # 'singletonPackages')". No @jupyterlab/builder release understands the
  # newer --core-package-file flag yet (only 4.6.0-alpha.* on npm), so until
  # one ships, overwrite the npm metadata with the real core data ourselves.
  local core_meta_dir="node_modules/@jupyterlab/core-meta"
  if [[ -f "$core_meta_dir/core.package.json" ]]; then
    cp "$core_meta_dir/core.package.json" "$core_meta_dir/package.json"
  fi
}

kuusi_remove_stale_labextension_symlink() {
  local python="$1"
  local prefix labext_dir

  prefix="$("$python" -c 'import sys; print(sys.prefix)')"

  for labext_dir in \
    "$prefix/share/jupyter/labextensions/jupyterlab-kuusi" \
    "$prefix/share/jupyter/labextensions/jupyterlab-lumen"; do
    if [[ -L "$labext_dir" ]]; then
      echo "==> Removing stale labextension symlink: $labext_dir"
      rm -f "$labext_dir"
    fi
  done
}
