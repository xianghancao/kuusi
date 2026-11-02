"""Kuusi AI — one chat session: wires AcpBridge + .agent persistence + the
permission round-trip, behind a plain `send(event)` sink.

AC-1 (Python side): no jupyter_server / jupyterlab / tornado imports. Pure enough
to unit-test with a fake agent and a list sink; the websocket handler is a thin
adapter over this class (send = ws.write_message, incoming ws json -> handle()).
"""
from __future__ import annotations

import asyncio
import mimetypes
import os
import time
from typing import Any, Callable, Optional
from uuid import uuid4

try:  # package import (runtime) / flat import (standalone tests)
    from .acp_bridge import AcpBridge
    from .agent_bundle import (append_message, init_working_dir, load, new_manifest, pack,
                               read_conversation, read_manifest, set_session_id, unpack)
    from .workspace_fs import list_files
except ImportError:  # pragma: no cover
    from acp_bridge import AcpBridge  # type: ignore[no-redef]
    from agent_bundle import (append_message, init_working_dir, load, new_manifest, pack,  # type: ignore[no-redef]
                              read_conversation, read_manifest, set_session_id, unpack)
    from workspace_fs import list_files  # type: ignore[no-redef]

Send = Callable[[dict], Any]


def _mid() -> str:
    return f"msg_{uuid4().hex[:8]}"


class ChatSession:
    """A single chat: frontend <-> (this) <-> AcpBridge, persisting to a `.agent`
    working directory. One prompt in flight at a time.

    Frontend actions (via `handle`):
        {"action": "prompt", "text": str}
        {"action": "permission", "tool_call_id": str, "option_id": str|None}
        {"action": "cancel"}
    """

    def __init__(self, send: Send, *, cwd: str, working_dir: str,
                 agent_path: Optional[str] = None,
                 executable: Optional[list[str]] = None, spawn: Any = None,
                 title: str = "Untitled") -> None:
        self._send = send
        self._cwd = cwd
        self._working_dir = working_dir
        self._agent_path = agent_path
        self._title = title
        self._executable = executable or ["claude-agent-acp"]
        # The agent reads/writes the workspace with its own built-in tools; what it
        # may touch is governed at runtime by the interactive permission flow
        # (permission_request -> the user approves or denies each tool call).
        kwargs: dict[str, Any] = dict(executable=executable, cwd=cwd,
                                      permission_resolver=self._resolve_permission)
        if spawn is not None:
            kwargs["spawn"] = spawn
        self._bridge = AcpBridge(self._on_event, **kwargs)
        self._pending: dict[str, asyncio.Future] = {}
        self._asst_text: list[str] = []
        self._asst_thought: list[str] = []
        self._last_usage: Optional[dict] = None
        self._prompt_task: Optional[asyncio.Task] = None
        self._started = False
        self._agent_started = False

    # -- lifecycle ---------------------------------------------------------- #
    async def start(self) -> None:
        # Resume an existing .agent if one is assigned and non-empty; else start fresh.
        if self._agent_path and os.path.isfile(self._agent_path) and os.path.getsize(self._agent_path) > 0:
            unpack(self._agent_path, self._working_dir)
            # If the bundle recorded a real agent session, ask the bridge to resume
            # it so the model keeps its memory, not just the transcript we replay below.
            resume_id = read_manifest(self._working_dir).get("agent_session_id")
            if resume_id:
                self._bridge.set_resume_session_id(str(resume_id))
        else:
            init_working_dir(self._working_dir, manifest=new_manifest(title=self._title, status="ACTIVE"))
        # Replay prior conversation to the frontend.
        messages = read_conversation(self._working_dir).get("messages", [])
        if messages:
            self._send({"type": "history", "messages": messages})
        self._started = True

    async def _ensure_agent(self) -> None:
        """Spawn the agent lazily on first use, so browsing files doesn't start it."""
        if not self._agent_started:
            try:
                await self._bridge.__aenter__()
            except (FileNotFoundError, NotADirectoryError, PermissionError) as exc:
                # The agent binary isn't installed / not on PATH. Surface a clear,
                # actionable message instead of a silent failure or raw traceback.
                binary = self._executable[0]
                self._send({"type": "error", "message": (
                    f"Could not start the AI agent '{binary}'. Check that it is "
                    f"installed and on PATH, and that you are signed in "
                    f"(e.g. run '{binary} login' in a terminal). [{exc}]")})
                raise
            self._agent_started = True
            # Record the real ACP session id so a later open can resume this chat
            # (load_session), instead of starting the model with an empty context.
            sid = self._bridge.session_id
            if sid:
                set_session_id(self._working_dir, str(sid))

    async def close(self) -> None:
        for fut in self._pending.values():
            if not fut.done():
                fut.set_result(None)
        self._pending.clear()
        if self._prompt_task is not None and not self._prompt_task.done():
            self._prompt_task.cancel()
        if self._agent_started:
            await self._bridge.__aexit__(None, None, None)
        self._persist()

    def _persist(self) -> bool:
        """Pack the working dir into the `.agent` — unless the on-disk file already
        holds more messages than we do (a concurrent, richer session saved it).
        That guard stops a stale session from clobbering newer content. Used by
        save, autosave and close. Returns True if written."""
        if not self._agent_path:
            return False
        try:
            here = len(read_conversation(self._working_dir).get("messages", []))
            on_disk = 0
            if os.path.isfile(self._agent_path) and os.path.getsize(self._agent_path) > 0:
                on_disk = len(load(self._agent_path).get("conversation", {}).get("messages", []))
            if on_disk > here:
                return False  # don't overwrite a richer saved state
        except Exception:  # noqa: BLE001 — a read error must not block saving
            pass
        pack(self._working_dir, self._agent_path)
        return True

    # -- frontend -> session ------------------------------------------------ #
    async def handle(self, msg: dict) -> None:
        action = msg.get("action")
        if action == "prompt":
            text = str(msg.get("text", ""))
            resources = self._resolve_refs(msg.get("refs"))
            content: dict[str, Any] = {"text": text}
            if resources:
                content["refs"] = [r["path"] for r in resources]
            append_message(self._working_dir, {
                "id": _mid(), "role": "user", "timestamp": time.time(),
                "content": content,
            })
            self._asst_text.clear()
            self._asst_thought.clear()
            self._last_usage = None
            # run in the background so we can still receive permission/cancel messages
            self._prompt_task = asyncio.ensure_future(
                self._run_prompt(text, resources))
        elif action == "permission":
            fut = self._pending.pop(str(msg.get("tool_call_id")), None)
            if fut is not None and not fut.done():
                fut.set_result(msg.get("option_id"))
        elif action == "cancel":
            await self._bridge.cancel()
        elif action == "config":
            config_id = msg.get("config_id")
            if config_id and self._agent_started:
                await self._bridge.set_config_option(config_id, msg.get("value"))
        elif action == "save":
            if self._agent_path:
                self._persist()
                self._send({"type": "saved", "path": self._agent_path,
                            "silent": bool(msg.get("silent"))})
        elif action == "list_workspace":
            self._send({"type": "workspace_files", "files": list_files(self._cwd)})

    def _resolve_refs(self, raw: Any) -> list[dict]:
        """Turn workspace-relative ref paths into file:// resources under cwd.
        Rejects anything that escapes the workspace root."""
        out: list[dict] = []
        seen: set[str] = set()
        root = os.path.realpath(self._cwd)
        for item in raw or []:
            rel = str(item or "").strip().lstrip("/")
            if not rel or rel in seen:
                continue
            abs_path = os.path.realpath(os.path.join(self._cwd, rel))
            if abs_path != root and os.path.commonpath([root, abs_path]) != root:
                continue  # outside the workspace — ignore
            if not os.path.isfile(abs_path):
                continue
            seen.add(rel)
            mime, _ = mimetypes.guess_type(abs_path)
            out.append({"path": rel, "uri": "file://" + abs_path,
                        "name": os.path.basename(abs_path), "mime_type": mime})
        return out

    async def _run_prompt(self, text: str, resources: Optional[list[dict]] = None) -> None:
        try:
            await self._ensure_agent()
            await self._bridge.prompt(text, resources)
        except Exception:  # noqa: BLE001 — already surfaced as an "error" event
            pass

    # -- bridge -> session -> frontend ------------------------------------- #
    def _on_event(self, event: dict) -> None:
        t = event.get("type")
        if t == "text":
            self._asst_text.append(event.get("text", ""))
        elif t == "thought":
            self._asst_thought.append(event.get("text", ""))
        elif t == "usage":
            self._last_usage = {"used": event.get("used"), "size": event.get("size"),
                                "cost": event.get("cost")}
        elif t == "done":
            self._flush_assistant_message()
        self._send(event)

    def _flush_assistant_message(self) -> None:
        text = "".join(self._asst_text)
        thought = "".join(self._asst_thought)
        if text or thought:
            content: dict[str, Any] = {"text": text}
            if thought:
                content["thinking"] = thought
            msg: dict[str, Any] = {"id": _mid(), "role": "assistant",
                                   "timestamp": time.time(), "content": content}
            if self._last_usage:
                msg["usage"] = self._last_usage
            append_message(self._working_dir, msg)
        self._asst_text.clear()
        self._asst_thought.clear()

    async def _resolve_permission(self, event: dict) -> Optional[str]:
        tcid = str(event.get("tool_call_id") or uuid4().hex)
        fut: asyncio.Future = asyncio.get_event_loop().create_future()
        self._pending[tcid] = fut
        return await fut
