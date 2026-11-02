"""Kuusi AI core — read-only import of a Jupyter AI `.chat` file into `.agent`.

AC-1 (Python side): no jupyter_server / jupyterlab imports — stdlib + agent_bundle.

A `.chat` is the on-disk snapshot of a jupyterlab_chat YChat (see docs). We parse
its `messages[]` and map them to `.agent` conversation messages. We never write
`.chat` back (its live form is a CRDT; see the spec). Mapping (docs/kuusi-ai-spec):
  sender contains "jupyter-ai-personas"  -> role "assistant"
  sender is a uuid hash                  -> role "user"
  body                                   -> content.text
  metadata.tool_calls[]                  -> tool_calls[] {id,name,args,result}
"""
from __future__ import annotations

import json
import os
from typing import Any, Optional

try:
    from .agent_bundle import append_message, init_working_dir, new_manifest
except ImportError:  # pragma: no cover - standalone test import
    from agent_bundle import append_message, init_working_dir, new_manifest  # type: ignore[no-redef]

_PERSONA_MARKER = "jupyter-ai-personas"


def _role(sender: str) -> str:
    return "assistant" if _PERSONA_MARKER in (sender or "") else "user"


def _map_tool_calls(metadata: Optional[dict]) -> list[dict]:
    calls = (metadata or {}).get("tool_calls") or []
    out: list[dict] = []
    for tc in calls:
        if not isinstance(tc, dict):
            continue
        out.append({
            "id": tc.get("tool_call_id") or tc.get("id"),
            "name": tc.get("title"),
            "kind": tc.get("kind"),
            "status": tc.get("status"),
            "args": tc.get("raw_input"),
            "result": tc.get("raw_output"),
        })
    return out


def map_message(chat_msg: dict) -> Optional[dict]:
    """Map one `.chat` message to an `.agent` conversation message, or None if it
    carries nothing (no body and no tool calls)."""
    if not isinstance(chat_msg, dict):
        return None
    if chat_msg.get("type") not in (None, "msg"):
        return None  # skip non-message entries

    body = chat_msg.get("body") or ""
    tool_calls = _map_tool_calls(chat_msg.get("metadata"))
    if not body and not tool_calls:
        return None

    msg: dict[str, Any] = {
        "id": chat_msg.get("id"),
        "role": _role(chat_msg.get("sender", "")),
        "content": {"text": body},
    }
    if "time" in chat_msg:
        msg["timestamp"] = chat_msg["time"]
    if tool_calls:
        msg["tool_calls"] = tool_calls
    return msg


def import_messages(chat_json: dict) -> list[dict]:
    """Map a parsed `.chat` document to a list of `.agent` messages."""
    messages = chat_json.get("messages") if isinstance(chat_json, dict) else None
    if not isinstance(messages, list):
        return []
    mapped = [map_message(m) for m in messages]
    return [m for m in mapped if m is not None]


def import_chat_file(chat_path: str | os.PathLike, working_dir: str | os.PathLike,
                     title: str = "Imported chat") -> list[dict]:
    """Read a `.chat` file and materialize an `.agent` working directory from it.
    Returns the imported messages."""
    with open(chat_path, "r", encoding="utf-8") as f:
        chat_json = json.load(f)
    messages = import_messages(chat_json)
    init_working_dir(working_dir, manifest=new_manifest(title=title, status="COMPLETED"))
    for msg in messages:
        append_message(working_dir, msg)
    return messages
