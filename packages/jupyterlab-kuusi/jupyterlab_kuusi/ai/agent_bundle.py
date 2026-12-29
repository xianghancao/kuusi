"""Kuusi AI core — `.agent` bundle I/O (server-side, filesystem).

AC-1 (Python side): this module must NOT import jupyter_server / jupyterlab glue.
Standard library only, so it is unit-testable without Jupyter and portable if the
core is ever reused outside JupyterLab.

Model (see docs/agent-specification.md v1.1):
  - live **working directory**: append-only `conversation.jsonl` + `artifacts/`
  - packed **`.agent`**: a ZIP checkpoint, written atomically (temp + rename)

The frontend never touches ZIP; it talks to the server, which owns this module.
"""
from __future__ import annotations

import json
import os
import tempfile
import time
import zipfile
from pathlib import Path
from typing import Any
from uuid import uuid4

SPEC_VERSION = "1.1"

_MANIFEST = "manifest.json"
_CONV_JSONL = "conversation.jsonl"   # live hot path
_CONV_JSON = "conversation.json"     # packed canonical form
_ENV_DIR = "environment"
_ART_DIR = "artifacts"
# Under artifacts/, only code/ is text; media/ and raw/ are binary.
_TEXT_ART_PREFIX = "code/"


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def new_manifest(title: str = "Untitled", session_id: str | None = None,
                 status: str = "ACTIVE") -> dict[str, Any]:
    now = time.time()
    return {
        "spec_version": SPEC_VERSION,
        "session_id": session_id or str(uuid4()),
        "created_at": now,
        "updated_at": now,
        "title": title,
        "status": status,
    }


def _dump(obj: Any) -> str:
    return json.dumps(obj, indent=2, ensure_ascii=False)


def _fold_jsonl(text: str) -> list[dict]:
    # Not splitlines(): it also breaks at U+2028, U+2029 and U+0085, which JSON
    # leaves inside a string.
    return [json.loads(ln) for ln in text.split("\n") if ln.strip()]


def _safe_member_dest(base: Path, name: str) -> Path:
    """Resolve a zip member path under `base`, rejecting escapes (../, abs)."""
    dest = (base / name).resolve()
    root = base.resolve()
    if dest != root and root not in dest.parents:
        raise ValueError(f"unsafe path in bundle: {name!r}")
    return dest


# --------------------------------------------------------------------------- #
# working directory (live session)
# --------------------------------------------------------------------------- #
def init_working_dir(working_dir: str | os.PathLike,
                     manifest: dict | None = None,
                     environment: dict[str, dict] | None = None) -> Path:
    wd = Path(working_dir)
    wd.mkdir(parents=True, exist_ok=True)
    (wd / _CONV_JSONL).touch()
    (wd / _MANIFEST).write_text(_dump(manifest or new_manifest()), encoding="utf-8")
    if environment:
        set_environment(wd, environment)
    return wd


def append_message(working_dir: str | os.PathLike, message: dict) -> None:
    """Hot path: append one message object as a line to conversation.jsonl."""
    wd = Path(working_dir)
    with open(wd / _CONV_JSONL, "a", encoding="utf-8") as f:
        f.write(json.dumps(message, ensure_ascii=False) + "\n")
    _touch_updated(wd)


def write_artifact(working_dir: str | os.PathLike, rel_path: str,
                   data: str | bytes) -> None:
    """Write a decoupled artifact under artifacts/<rel_path> (text or binary)."""
    p = _safe_member_dest(Path(working_dir), f"{_ART_DIR}/{rel_path}")
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, (bytes, bytearray)):
        p.write_bytes(bytes(data))
    else:
        p.write_text(str(data), encoding="utf-8")


def set_environment(working_dir: str | os.PathLike, environment: dict[str, dict]) -> None:
    """environment maps a filename ('workspace.json', ...) to a JSON object."""
    envd = Path(working_dir) / _ENV_DIR
    envd.mkdir(parents=True, exist_ok=True)
    for name, obj in environment.items():
        (envd / name).write_text(_dump(obj), encoding="utf-8")


def read_environment(working_dir: str | os.PathLike, name: str) -> dict | None:
    """Read one environment/<name> JSON file (the `set_environment` counterpart),
    or None if it was never written — e.g. a `.agent` saved before that key existed."""
    p = Path(working_dir) / _ENV_DIR / name
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def read_conversation(working_dir: str | os.PathLike) -> dict:
    wd = Path(working_dir)
    jsonl = wd / _CONV_JSONL
    if jsonl.exists():
        return {"messages": _fold_jsonl(jsonl.read_text(encoding="utf-8"))}
    js = wd / _CONV_JSON
    if js.exists():
        return json.loads(js.read_text(encoding="utf-8"))
    return {"messages": []}


def _touch_updated(wd: Path) -> None:
    mp = wd / _MANIFEST
    if mp.exists():
        m = json.loads(mp.read_text(encoding="utf-8"))
        m["updated_at"] = time.time()
        mp.write_text(_dump(m), encoding="utf-8")


def read_manifest(working_dir: str | os.PathLike) -> dict:
    """Read the working directory's manifest, or {} when there is none."""
    mp = Path(working_dir) / _MANIFEST
    if mp.exists():
        try:
            return json.loads(mp.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def set_session_id(working_dir: str | os.PathLike, session_id: str) -> None:
    """Record the agent's real ACP session id, so a later open can resume it with
    `load_session`. Kept distinct from the manifest's own `session_id` (the bundle
    identity, a placeholder UUID), which is never a resumable agent session."""
    wd = Path(working_dir)
    mp = wd / _MANIFEST
    m = read_manifest(wd) if mp.exists() else new_manifest()
    if m.get("agent_session_id") == session_id:
        return
    m["agent_session_id"] = session_id
    m["updated_at"] = time.time()
    mp.write_text(_dump(m), encoding="utf-8")


def set_agent_id(working_dir: str | os.PathLike, agent_id: str) -> None:
    """Record which ACP backend (claude/cursor/antigravity/codex) this chat last used,
    so a later open of the same `.agent` can default back to it instead of the
    globally configured backend."""
    wd = Path(working_dir)
    mp = wd / _MANIFEST
    m = read_manifest(wd) if mp.exists() else new_manifest()
    if m.get("agent_id") == agent_id:
        return
    m["agent_id"] = agent_id
    m["updated_at"] = time.time()
    mp.write_text(_dump(m), encoding="utf-8")


def set_model(working_dir: str | os.PathLike, model: str) -> None:
    """Record the model config id last selected, so a later open can default back
    to it instead of whatever the agent process starts with."""
    wd = Path(working_dir)
    mp = wd / _MANIFEST
    m = read_manifest(wd) if mp.exists() else new_manifest()
    if m.get("model") == model:
        return
    m["model"] = model
    m["updated_at"] = time.time()
    mp.write_text(_dump(m), encoding="utf-8")


# --------------------------------------------------------------------------- #
# pack / unpack / load
# --------------------------------------------------------------------------- #
def pack(working_dir: str | os.PathLike, out_path: str | os.PathLike) -> None:
    """Materialize the working directory into a `.agent` ZIP, atomically."""
    wd = Path(working_dir)
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    manifest_path = wd / _MANIFEST
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else new_manifest()
    conversation = read_conversation(wd)

    fd, tmp = tempfile.mkstemp(suffix=".agent", dir=str(out.parent))
    os.close(fd)
    try:
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr(_MANIFEST, _dump(manifest))
            z.writestr(_CONV_JSON, _dump(conversation))  # canonical array form
            envd = wd / _ENV_DIR
            if envd.is_dir():
                for p in sorted(envd.glob("*.json")):
                    z.writestr(f"{_ENV_DIR}/{p.name}", p.read_text(encoding="utf-8"))
            artd = wd / _ART_DIR
            if artd.is_dir():
                for p in sorted(artd.rglob("*")):
                    if p.is_file():
                        z.writestr(p.relative_to(wd).as_posix(), p.read_bytes())
        os.replace(tmp, out)  # atomic on the same filesystem
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def peek_manifest(agent_path: str | os.PathLike) -> dict:
    """Read only the manifest from a packed `.agent` ZIP — no extract. Used to
    show last-used-model/backend before the websocket even connects, so the
    chat can open on the same agent it was last used with."""
    with zipfile.ZipFile(agent_path, "r") as z:
        names = {n for n in z.namelist() if not n.endswith("/")}
        if _MANIFEST not in names:
            return {}
        try:
            return json.loads(z.read(_MANIFEST).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return {}


def peek_conversation(agent_path: str | os.PathLike) -> list[dict]:
    """Read only the conversation from a packed `.agent` ZIP — no extract.

    Used to stream history to the UI before a full `unpack` (artifacts / env)
    finishes; large bundles on slow disks (e.g. iCloud) otherwise leave the chat
    blank for many seconds.
    """
    with zipfile.ZipFile(agent_path, "r") as z:
        names = {n for n in z.namelist() if not n.endswith("/")}
        if _CONV_JSONL in names:
            return _fold_jsonl(z.read(_CONV_JSONL).decode("utf-8"))
        if _CONV_JSON in names:
            conv = json.loads(z.read(_CONV_JSON).decode("utf-8"))
            if isinstance(conv, dict):
                msgs = conv.get("messages", [])
                return msgs if isinstance(msgs, list) else []
            return conv if isinstance(conv, list) else []
        return []


def unpack(agent_path: str | os.PathLike, working_dir: str | os.PathLike) -> Path:
    """Extract a `.agent` into a working directory, with conversation.jsonl as the
    ready hot path. Rejects members whose path escapes the working directory."""
    wd = Path(working_dir)
    wd.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(agent_path, "r") as z:
        names = [n for n in z.namelist() if not n.endswith("/")]

        if _MANIFEST in names:
            (wd / _MANIFEST).write_bytes(z.read(_MANIFEST))

        # conversation → write the jsonl hot path
        if _CONV_JSONL in names:
            (wd / _CONV_JSONL).write_bytes(z.read(_CONV_JSONL))
        elif _CONV_JSON in names:
            conv = json.loads(z.read(_CONV_JSON).decode("utf-8"))
            msgs = conv.get("messages", []) if isinstance(conv, dict) else conv
            with open(wd / _CONV_JSONL, "w", encoding="utf-8") as f:
                f.writelines(json.dumps(m, ensure_ascii=False) + "\n" for m in msgs)
        else:
            (wd / _CONV_JSONL).touch()

        for name in names:
            if name.startswith((f"{_ENV_DIR}/", f"{_ART_DIR}/")):
                dest = _safe_member_dest(wd, name)
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(z.read(name))
    return wd


def load(agent_path: str | os.PathLike) -> dict:
    """Read a packed `.agent` directly to a dict. Binary artifacts stay bytes."""
    with zipfile.ZipFile(agent_path, "r") as z:
        names = [n for n in z.namelist() if not n.endswith("/")]
        manifest = json.loads(z.read(_MANIFEST).decode("utf-8")) if _MANIFEST in names else {}

        if _CONV_JSONL in names:
            conversation = {"messages": _fold_jsonl(z.read(_CONV_JSONL).decode("utf-8"))}
        elif _CONV_JSON in names:
            conversation = json.loads(z.read(_CONV_JSON).decode("utf-8"))
        else:
            conversation = {"messages": []}

        artifacts: dict[str, Any] = {}
        environment: dict[str, Any] = {}
        for name in names:
            if name.startswith(f"{_ART_DIR}/"):
                key = name[len(_ART_DIR) + 1:]
                raw = z.read(name)
                artifacts[key] = raw.decode("utf-8") if key.startswith(_TEXT_ART_PREFIX) else raw
            elif name.startswith(f"{_ENV_DIR}/") and name.endswith(".json"):
                environment[name[len(_ENV_DIR) + 1:]] = json.loads(z.read(name).decode("utf-8"))

        return {"manifest": manifest, "conversation": conversation,
                "artifacts": artifacts, "environment": environment}
