"""Kuusi AI core — read-only workspace filesystem (pure, stdlib).

AC-1 (Python side): stdlib only, so it is unit-testable and portable. The MCP
server (workspace_mcp.py) is a thin wrapper over these functions.

Scoping rules (docs/kuusi-ai-spec.md → workspace):
  - list/read are confined to `root`; paths that escape it are rejected
  - `exclude` glob patterns (e.g. "private/**", "**/*.key") hide files
  - a small built-in ignore set skips noise (.git, node_modules, …)
  - reads are size-capped
"""
from __future__ import annotations

import fnmatch
import os
from pathlib import Path

DEFAULT_IGNORE = {".git", "node_modules", "__pycache__", ".ipynb_checkpoints", ".DS_Store"}
MAX_FILE_BYTES = 200_000


def _patterns(exclude: list[str] | None) -> list[str]:
    # fnmatch's `*` already spans `/`, so collapsing `**` -> `*` handles the
    # common cases ("dir/**", "**/*.key").
    return [p.replace("**", "*") for p in (exclude or [])]


def _excluded(relpath: str, patterns: list[str]) -> bool:
    return any(fnmatch.fnmatch(relpath, p) for p in patterns)


def list_files(root: str | os.PathLike, exclude: list[str] | None = None,
               max_files: int = 2000) -> list[str]:
    """Relative POSIX paths of files under `root`, excluded/ignored ones dropped."""
    root_path = Path(root).resolve()
    patterns = _patterns(exclude)
    out: list[str] = []
    for dirpath, dirnames, filenames in os.walk(root_path):
        dirnames[:] = [d for d in dirnames if d not in DEFAULT_IGNORE]
        for name in filenames:
            if name in DEFAULT_IGNORE:
                continue
            rel = os.path.relpath(os.path.join(dirpath, name), root_path).replace(os.sep, "/")
            if _excluded(rel, patterns):
                continue
            out.append(rel)
            if len(out) >= max_files:
                return sorted(out)
    return sorted(out)


def _safe(root: Path, rel: str) -> Path:
    dest = (root / rel).resolve()
    if dest != root and root not in dest.parents:
        raise ValueError(f"path escapes workspace: {rel!r}")
    return dest


def read_file(root: str | os.PathLike, rel_path: str, exclude: list[str] | None = None,
              max_bytes: int = MAX_FILE_BYTES) -> str:
    """Read a workspace file as text (utf-8, errors replaced), size-capped.
    Raises ValueError (escape), PermissionError (excluded), FileNotFoundError."""
    root_path = Path(root).resolve()
    rel = str(rel_path).replace(os.sep, "/").lstrip("/")
    if _excluded(rel, _patterns(exclude)):
        raise PermissionError(f"excluded from workspace: {rel_path!r}")
    dest = _safe(root_path, rel)
    if not dest.is_file():
        raise FileNotFoundError(rel_path)
    raw = dest.read_bytes()
    text = raw[:max_bytes].decode("utf-8", errors="replace")
    if len(raw) > max_bytes:
        text += f"\n… [truncated at {max_bytes} bytes]"
    return text
