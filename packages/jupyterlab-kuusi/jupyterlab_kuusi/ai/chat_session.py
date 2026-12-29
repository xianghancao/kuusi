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
import shutil
import time
from collections.abc import Callable
from typing import Any
from uuid import uuid4

try:  # package import (runtime) / flat import (standalone tests)
    from .agent_bundle import (
        append_message,
        init_working_dir,
        load,
        new_manifest,
        pack,
        peek_conversation,
        read_conversation,
        read_environment,
        read_manifest,
        set_agent_id,
        set_environment,
        set_model,
        set_session_id,
        unpack,
    )
    from .workspace_fs import list_files
except ImportError:  # pragma: no cover
    from agent_bundle import (  # type: ignore[no-redef]
        append_message,
        init_working_dir,
        load,
        new_manifest,
        pack,
        peek_conversation,
        read_conversation,
        read_environment,
        read_manifest,
        set_agent_id,
        set_environment,
        set_model,
        set_session_id,
        unpack,
    )
    from workspace_fs import list_files  # type: ignore[no-redef]

# `agent-client-protocol` (import name `acp`) needs Python ≥ 3.10. Keep the
# websocket route alive without it so the UI can show a clear Connect error
# instead of hanging on Connecting… when the package is missing.
try:
    from .acp_bridge import AcpBridge
    _ACP_IMPORT_ERROR: BaseException | None = None
except ImportError as _acp_exc:  # pragma: no cover
    try:
        from acp_bridge import AcpBridge  # type: ignore[no-redef]
        _ACP_IMPORT_ERROR = None
    except ImportError:
        AcpBridge = None  # type: ignore[misc, assignment]
        _ACP_IMPORT_ERROR = _acp_exc

Send = Callable[[dict], Any]

_ACP_MISSING_MSG = (
    "Kuusi AI needs the Python package `agent-client-protocol` "
    "(import name `acp`) on Python 3.10+. "
    "Your Jupyter server Python is too old or the package is not installed. "
    "Install it into the same environment that runs `jupyter lab`, then restart."
)

# How long the agent may go completely silent mid-turn before `_run_prompt`
# gives up on it and respawns — catches the ACP subprocess (a long-lived Node
# CLI) hanging rather than genuinely crashing, most often after the chat sat
# idle for a while: the subprocess's own connection to the model provider
# stalls, so neither an event nor an exception ever arrives and the frontend
# is left showing "Working…" forever (the bug this guards against). Generous
# on purpose — a single slow tool call can legitimately produce no events for
# minutes — and reset on every event, see `_on_event`.
_STUCK_AGENT_TIMEOUT = 240.0
_STUCK_AGENT_POLL = 5.0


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
                 agent_path: str | None = None,
                 executable: list[str] | None = None, spawn: Any = None,
                 title: str = "Untitled", agent_id: str = "claude") -> None:
        self._send = send
        self._cwd = cwd
        self._working_dir = working_dir
        self._agent_path = agent_path
        self._title = title
        self._agent_id = agent_id
        self._executable = executable or ["claude-agent-acp"]
        # Unit tests inject a fake `spawn`; skip PATH probing in that case so a
        # missing real binary does not fail the suite.
        self._probe_path = spawn is None
        # The agent reads/writes the workspace with its own built-in tools; what it
        # may touch is governed at runtime by the interactive permission flow
        # (permission_request -> the user approves or denies each tool call).
        self._spawn = spawn
        # Built lazily in _ensure_agent so a missing `acp` package still lets the
        # session open (history / save) and report a clear agent_status error.
        self._bridge: Any = None
        self._pending: dict[str, asyncio.Future] = {}
        self._asst_text: list[str] = []
        self._asst_thought: list[str] = []
        self._last_usage: dict | None = None
        self._prompt_task: asyncio.Task | None = None
        self._started = False
        self._agent_started = False
        self._resume_session_id: str | None = None
        # Refreshed on every bridge event (_on_event) — how `_run_prompt` tells
        # a genuinely slow turn from a stuck one.
        self._last_event_at: float = 0.0

    def _make_bridge(self) -> Any:
        if AcpBridge is None:
            raise RuntimeError(_ACP_MISSING_MSG) from _ACP_IMPORT_ERROR
        kwargs: dict[str, Any] = {
            "executable": self._executable,
            "cwd": self._cwd,
            "permission_resolver": self._resolve_permission,
        }
        if self._spawn is not None:
            kwargs["spawn"] = self._spawn
        return AcpBridge(self._on_event, **kwargs)

    # -- lifecycle ---------------------------------------------------------- #
    async def start(self) -> None:
        # Resume an existing .agent if one is assigned and non-empty; else start fresh.
        self._resume_session_id = None
        if self._agent_path and os.path.isfile(self._agent_path) and os.path.getsize(self._agent_path) > 0:
            # 1) Peek conversation from the ZIP and push history immediately so the
            #    UI is not blank while a full unpack (artifacts on slow/iCloud disks)
            #    runs. 2) Yield so Tornado can flush the websocket. 3) Unpack.
            peeked: list = []
            try:
                peeked = peek_conversation(self._agent_path)
            except Exception:  # noqa: BLE001 — fall through to unpack + read
                peeked = []
            if peeked:
                self._send({"type": "history", "messages": peeked})
                await asyncio.sleep(0)

            try:
                await asyncio.to_thread(unpack, self._agent_path, self._working_dir)
            except Exception as exc:
                raise RuntimeError(
                    f"{os.path.basename(self._agent_path)} could not be read ({exc}). "
                    "Kuusi leaves the file as it is."
                ) from exc
            # If the bundle recorded a real agent session, ask the bridge to resume
            # it so the model keeps its memory, not just the transcript we replay.
            resume_id = read_manifest(self._working_dir).get("agent_session_id")
            if resume_id:
                self._resume_session_id = str(resume_id)

            # Restore the Queue card (held/parked prompts) from a prior save.
            # A `.agent` saved before this existed has no queue.json — the
            # frontend's own empty-queue / Hold-off defaults then stand.
            queue_state = read_environment(self._working_dir, "queue.json")
            if queue_state:
                self._send({
                    "type": "queue",
                    "items": queue_state.get("items", []),
                    "hold": bool(queue_state.get("hold")),
                })

            if not peeked:
                messages = read_conversation(self._working_dir).get("messages", [])
                if messages:
                    self._send({"type": "history", "messages": messages})
        else:
            init_working_dir(self._working_dir, manifest=new_manifest(title=self._title, status="ACTIVE"))
        self._started = True

    async def _ensure_agent(self) -> None:
        """Spawn the agent lazily on first use, so browsing files doesn't start it."""
        if self._agent_started and self._bridge is not None and not self._bridge.is_alive:
            # The subprocess exited on its own (e.g. its own idle timeout) without
            # our prompt() ever noticing — drop the stale bridge so the spawn
            # below starts a fresh one instead of talking to a dead process.
            await self._teardown_bridge()
        if not self._agent_started:
            binary = self._executable[0]
            if AcpBridge is None:
                self._send({
                    "type": "agent_status",
                    "available": False,
                    "stopped": True,
                    "binary": binary,
                    "message": _ACP_MISSING_MSG,
                })
                self._send({"type": "error", "message": _ACP_MISSING_MSG})
                raise RuntimeError(_ACP_MISSING_MSG)
            # Proactive PATH check → sticky banner above the input (agent_status).
            if self._probe_path and shutil.which(binary) is None:
                self._send({
                    "type": "agent_status",
                    "available": False,
                    "binary": binary,
                })
                raise FileNotFoundError(binary)
            if self._bridge is None:
                self._bridge = self._make_bridge()
                if self._resume_session_id:
                    self._bridge.set_resume_session_id(self._resume_session_id)
            try:
                await self._bridge.__aenter__()
            except (FileNotFoundError, NotADirectoryError, PermissionError) as exc:
                # Binary missing / not executable. Prefer the sticky input banner
                # (agent_status) over a transcript error note.
                self._send({
                    "type": "agent_status",
                    "available": False,
                    "binary": binary,
                    "message": str(exc),
                })
                raise
            self._agent_started = True
            self._send({
                "type": "agent_status",
                "available": True,
                "binary": binary,
            })
            # Record which backend this chat last used, so a later open can
            # default back to it instead of the globally configured one.
            set_agent_id(self._working_dir, self._agent_id)
            # Record the real ACP session id so a later open can resume this chat
            # (load_session), instead of starting the model with an empty context.
            sid = self._bridge.session_id
            if sid:
                set_session_id(self._working_dir, str(sid))
                self._resume_session_id = str(sid)

    async def _teardown_bridge(self) -> None:
        """Tear down the ACP subprocess only — no `_prompt_task` cancellation.

        Shared by `_stop_agent` (the explicit Connected → Connect action, which
        also cancels any in-flight prompt task) and the stuck-agent recovery in
        `_run_prompt`, which runs *from* that very task: cancelling it there
        would await a task on itself and deadlock.
        """
        if self._agent_started and self._bridge is not None:
            try:
                await self._bridge.__aexit__(None, None, None)
            except Exception:  # noqa: BLE001 — still reset local state
                pass
            self._agent_started = False
            # Carry the last ACP session id onto a fresh bridge so reconnect can resume.
            resume = self._bridge.session_id
            if resume:
                self._resume_session_id = str(resume)
            self._bridge = None

    async def _stop_agent(self) -> None:
        """Tear down the ACP subprocess; keep the Jupyter websocket / .agent file.

        Used by the toolbar Connected → Connect control. Rebuilds the bridge so a
        later start_agent / first prompt can spawn cleanly again.
        """
        if self._prompt_task is not None and not self._prompt_task.done():
            self._prompt_task.cancel()
            try:
                await self._prompt_task
            except (asyncio.CancelledError, Exception):  # noqa: BLE001
                pass
            self._prompt_task = None
        await self._teardown_bridge()
        self._send({
            "type": "agent_status",
            "available": False,
            "stopped": True,
            "binary": self._executable[0],
        })

    async def close(self) -> None:
        for fut in self._pending.values():
            if not fut.done():
                fut.set_result(None)
        self._pending.clear()
        if self._prompt_task is not None and not self._prompt_task.done():
            self._prompt_task.cancel()
        if self._agent_started and self._bridge is not None:
            await self._bridge.__aexit__(None, None, None)
        # Not opened (unreadable, or closed at once): the working dir does not hold
        # the chat, and packing it would replace the file with an empty one.
        if self._started:
            self._persist()

    def set_agent_path(self, path: str | None) -> None:
        """The chat's `.agent` was renamed or moved: from now on, save (and the
        save on close) go to the new path. Without this the session keeps
        packing to the old name and recreates it beside the renamed file."""
        self._agent_path = path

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
            value = msg.get("value")
            if config_id and self._agent_started:
                await self._bridge.set_config_option(config_id, value)
            if config_id == "model" and isinstance(value, str) and value:
                set_model(self._working_dir, value)
        elif action == "mode":
            mode_id = msg.get("mode_id")
            if mode_id and self._agent_started:
                await self._bridge.set_session_mode(mode_id)
        elif action == "save":
            if self._agent_path:
                if "queue" in msg or "queue_hold" in msg:
                    set_environment(self._working_dir, {"queue.json": {
                        "items": msg.get("queue") or [],
                        "hold": bool(msg.get("queue_hold")),
                    }})
                self._persist()
                self._send({"type": "saved", "path": self._agent_path,
                            "silent": bool(msg.get("silent"))})
        elif action == "list_workspace":
            self._send({"type": "workspace_files", "files": list_files(self._cwd)})
        elif action == "start_agent":
            # Spawn the agent eagerly (on chat open) so it advertises its config
            # options — model / mode / effort — and the UI can show them before the
            # first prompt. Idempotent: _ensure_agent no-ops once started.
            try:
                await self._ensure_agent()
            except (FileNotFoundError, NotADirectoryError, PermissionError):
                # _ensure_agent already emitted agent_status (missing binary banner).
                pass
            except Exception as exc:  # noqa: BLE001 — keep toolbar from hanging on Connecting…
                if not self._agent_started:
                    self._send({
                        "type": "agent_status",
                        "available": False,
                        "stopped": True,
                        "binary": self._executable[0],
                        "message": str(exc),
                    })
        elif action == "stop_agent":
            await self._stop_agent()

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

    async def _run_prompt(self, text: str, resources: list[dict] | None = None) -> None:
        try:
            await self._ensure_agent()
        except Exception:  # noqa: BLE001 — already surfaced as agent_status/error
            return
        self._last_event_at = time.time()
        task = asyncio.ensure_future(self._bridge.prompt(text, resources))
        while not task.done():
            await asyncio.wait({task}, timeout=_STUCK_AGENT_POLL)
            if task.done():
                break
            if self._pending:
                # A permission dialog is open — that is waiting on the *user*,
                # not a stuck agent, and can take arbitrarily long.
                self._last_event_at = time.time()
                continue
            if time.time() - self._last_event_at < _STUCK_AGENT_TIMEOUT:
                continue
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):  # noqa: BLE001
                pass
            self._send({
                "type": "error",
                "message": (
                    f"No response from the agent for over {int(_STUCK_AGENT_TIMEOUT)}s — "
                    "it may have become unresponsive (common after the chat has sat idle "
                    "for a while). Restarted it; send your message again."
                ),
            })
            # Not _stop_agent: it cancels self._prompt_task, which is the task
            # running this very coroutine — awaiting it here would deadlock.
            await self._teardown_bridge()
            return
        try:
            await task  # propagate a prompt() failure; it already emitted "error"
        except Exception:  # noqa: BLE001 — already surfaced as an "error" event
            pass

    # -- bridge -> session -> frontend ------------------------------------- #
    def _on_event(self, event: dict) -> None:
        self._last_event_at = time.time()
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

    async def _resolve_permission(self, event: dict) -> str | None:
        tcid = str(event.get("tool_call_id") or uuid4().hex)
        fut: asyncio.Future = asyncio.get_event_loop().create_future()
        self._pending[tcid] = fut
        return await fut
