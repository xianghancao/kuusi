"""Kuusi AI core — ACP bridge (server-side).

AC-1 (Python side): no jupyter_server / jupyterlab imports — only `acp` + stdlib,
so the bridge is unit-testable with a fake agent and portable.

Translates ACP agent callbacks into **plain-dict events** and exposes prompt /
cancel / permission-resolution. The UI/websocket layer (or a test) consumes the
events and feeds decisions back. Grown from `spikes/acp/acp_spike.py`.

Event shapes (all JSON-serializable, ready for a websocket):
    {"type": "session",            "session_id": str}
    {"type": "text",               "session_id": str, "text": str}
    {"type": "thought",            "session_id": str, "text": str}
    {"type": "tool_call",          "session_id": str, "phase": "start"|"progress",
                                    "tool_call_id": str, "title": str, "kind": str, "status": str}
    {"type": "usage",              "session_id": str, "used": int, "size": int, "cost": float|None}
    {"type": "mode",               "session_id": str, "current_mode_id": str}
    {"type": "commands",           "session_id": str,
                                    "commands": [{"name": str, "description"?: str}]}
    {"type": "permission_request", "session_id": str, "tool_call_id": str, "title": str,
                                    "options": [{"option_id","name","kind"}]}
    {"type": "done",               "session_id": str, "stop_reason": str|None}
    {"type": "error",              "session_id": str, "message": str}
"""
from __future__ import annotations

import os
import shutil
import sys
from contextlib import asynccontextmanager
from types import SimpleNamespace
from typing import Any, Awaitable, Callable, Optional

from acp import PROTOCOL_VERSION, Client, spawn_agent_process
from acp.schema import (
    AgentMessageChunk,
    AgentThoughtChunk,
    AllowedOutcome,
    AvailableCommandsUpdate,
    ClientCapabilities,
    ConfigOptionUpdate,
    CurrentModeUpdate,
    DeniedOutcome,
    FileSystemCapabilities,
    Implementation,
    PermissionOption,
    RequestPermissionResponse,
    ResourceContentBlock,
    TextContentBlock,
    ToolCallProgress,
    ToolCallStart,
    ToolCallUpdate,
    UsageUpdate,
)

Emit = Callable[[dict], None]
# Given a permission_request event, return the chosen option_id, or None to deny.
PermissionResolver = Callable[[dict], Awaitable[Optional[str]]]


async def _auto_deny(_event: dict) -> Optional[str]:
    """Safe default: deny every permission request. Real callers inject a policy."""
    return None


def _content_text(content: Any) -> str:
    return content.text if isinstance(content, TextContentBlock) else f"<{type(content).__name__}>"


def _modes_to_dict(modes: Any) -> Optional[dict]:
    """Serialize the agent's real ACP session modes — the dedicated permission
    posture switch (Auto / Manual / Plan / …) set via the `session/set_mode`
    RPC — to a plain dict. Distinct from `_config_to_dicts`: `config_options`
    is a separate, unrelated ACP mechanism for arbitrary agent settings, and an
    agent is free to expose neither, either, or both (one may even tag a
    config option's `category` as "mode" without it being this one)."""
    if modes is None:
        return None
    try:
        return {
            "current_mode_id": modes.current_mode_id,
            "available_modes": [
                {"id": m.id, "name": m.name} for m in (modes.available_modes or [])
            ],
        }
    except Exception:  # noqa: BLE001
        return None


def _config_to_dicts(options: Any) -> list[dict]:
    """Serialize agent config options (mode / model / effort / …) to plain dicts
    for the websocket: each has id, name, current_value, options[{value,name,description}]."""
    out: list[dict] = []
    for opt in options or []:
        try:
            out.append(opt.model_dump(mode="json", by_alias=False, exclude_none=True))
        except Exception:  # noqa: BLE001
            pass
    return out


class AcpEventClient(Client):
    """ACP Client that turns agent callbacks into plain-dict events.

    Pure and directly unit-testable: construct with an emit sink + permission
    resolver, then call `session_update` / `request_permission` with acp.schema
    objects and assert what was emitted."""

    def __init__(self, emit: Emit, permission_resolver: PermissionResolver = _auto_deny) -> None:
        self._emit = emit
        self._resolve_permission = permission_resolver
        # While True, swallow session updates instead of emitting them. Set during
        # `load_session`, which replays the whole prior conversation back as updates:
        # we already have that history (from the .agent) and have shown it, so these
        # must not reach the frontend (double transcript) or the live buffers.
        self.suppress = False

    async def session_update(self, session_id: str, update: Any, **kwargs: Any) -> None:
        if self.suppress:
            return
        if isinstance(update, AgentMessageChunk):
            self._emit({"type": "text", "session_id": session_id, "text": _content_text(update.content)})
        elif isinstance(update, AgentThoughtChunk):
            self._emit({"type": "thought", "session_id": session_id, "text": _content_text(update.content)})
        elif isinstance(update, (ToolCallStart, ToolCallProgress)):
            self._emit({
                "type": "tool_call",
                "session_id": session_id,
                "phase": "start" if isinstance(update, ToolCallStart) else "progress",
                "tool_call_id": update.tool_call_id,
                "title": update.title,
                "kind": update.kind,
                "status": update.status,
            })
        elif isinstance(update, UsageUpdate):
            # `cost` is a pydantic `Cost` (amount/currency), not JSON-serializable
            # as-is — dump it so every event stays pure JSON for the websocket.
            cost = update.cost
            self._emit({"type": "usage", "session_id": session_id,
                        "used": update.used, "size": update.size,
                        "cost": cost.model_dump(mode="json") if cost is not None else None})
        elif isinstance(update, CurrentModeUpdate):
            self._emit({"type": "mode", "session_id": session_id,
                        "current_mode_id": update.current_mode_id})
        elif isinstance(update, AvailableCommandsUpdate):
            # Slash skills / commands: name + description for the drawer list.
            cmds: list[dict] = []
            for c in (update.available_commands or []):
                name = getattr(c, "name", None)
                if not name:
                    continue
                entry: dict = {"name": str(name)}
                desc = getattr(c, "description", None)
                if desc:
                    entry["description"] = str(desc)
                cmds.append(entry)
            self._emit({"type": "commands", "session_id": session_id, "commands": cmds})
        elif isinstance(update, ConfigOptionUpdate):
            self._emit({"type": "config", "session_id": session_id,
                        "config_options": _config_to_dicts(update.config_options)})
        # unknown update kinds are ignored (forward-compatible)

    async def request_permission(self, session_id: str, tool_call: ToolCallUpdate,
                                 options: list[PermissionOption], **kwargs: Any) -> RequestPermissionResponse:
        event = {
            "type": "permission_request",
            "session_id": session_id,
            "tool_call_id": getattr(tool_call, "tool_call_id", None),
            "title": getattr(tool_call, "title", None),
            "options": [{"option_id": o.option_id, "name": o.name, "kind": o.kind} for o in options],
        }
        self._emit(event)
        chosen = await self._resolve_permission(event)
        if chosen is not None and chosen in {o.option_id for o in options}:
            return RequestPermissionResponse(outcome=AllowedOutcome(option_id=chosen, outcome="selected"))
        return RequestPermissionResponse(outcome=DeniedOutcome(outcome="cancelled"))

    async def write_text_file(self, session_id: str, path: str, content: str, **kwargs: Any):
        raise NotImplementedError("fs write not served; context flows via MCP")

    async def read_text_file(self, session_id: str, path: str, line=None, limit=None, **kwargs: Any):
        raise NotImplementedError("fs read not served; context flows via MCP")


def _agent_env() -> dict[str, str]:
    """Env for the ACP subprocess.

    `claude-agent-acp` is a Node shebang script (`#!/usr/bin/env node`). JupyterLab
    Desktop often starts with a conda env PATH that has no `node`, which makes the
    agent exit immediately ("Connection closed"). Prefer the current PATH, then
    append bins that are likely to hold Node / Claude.
    """
    env = dict(os.environ)
    path_parts = [p for p in env.get("PATH", "").split(os.pathsep) if p]
    extras: list[str] = []
    # This Python's bin (…/envs/py311/bin) and its parent install's bin (…/anaconda3/bin).
    for candidate in (
        os.path.join(sys.prefix, "bin"),
        os.path.join(sys.base_prefix, "bin"),
        "/opt/homebrew/bin",
        "/usr/local/bin",
    ):
        if candidate and os.path.isdir(candidate) and candidate not in path_parts and candidate not in extras:
            extras.append(candidate)
    if extras:
        env["PATH"] = os.pathsep.join([*path_parts, *extras])
    # Point the adapter at a known Claude CLI when present (avoids optional-deps lookup).
    if not env.get("CLAUDE_CODE_EXECUTABLE"):
        claude = shutil.which("claude", path=env.get("PATH"))
        if claude:
            env["CLAUDE_CODE_EXECUTABLE"] = claude
    return env


@asynccontextmanager
async def _default_spawn(client: Client, executable: list[str], cwd: str):
    async with spawn_agent_process(
        client, executable[0], *executable[1:], cwd=cwd, env=_agent_env(),
    ) as (conn, process):
        yield conn, process


class AcpBridge:
    """Orchestrates one ACP session: spawn → initialize → new_session → prompt.

    Async context manager. `spawn` is injectable (defaults to spawning
    `claude-agent-acp`), so tests drive it with a fake connection — no subprocess."""

    def __init__(self, emit: Emit, *, executable: list[str] | None = None, cwd: str = ".",
                 mcp_servers: list | None = None,
                 permission_resolver: PermissionResolver = _auto_deny,
                 spawn=_default_spawn,
                 resume_session_id: Optional[str] = None,
                 client_name: str = "Kuusi AI", client_version: str = "0.0.1") -> None:
        self._emit = emit
        self._executable = executable or ["claude-agent-acp"]
        self._cwd = cwd
        self._mcp_servers = mcp_servers or []
        self._client = AcpEventClient(emit, permission_resolver)
        self._spawn = spawn
        # When set, `__aenter__` tries `load_session` to restore the agent's memory
        # of a prior conversation, falling back to `new_session` if that fails.
        self._resume_session_id = resume_session_id
        self._client_name = client_name
        self._client_version = client_version
        self._cm: Any = None
        self._conn: Any = None
        self._process: Any = None
        self._session_id: Optional[str] = None

    @property
    def session_id(self) -> Optional[str]:
        return self._session_id

    @property
    def is_alive(self) -> bool:
        """False only once we have positive evidence the subprocess exited
        (`returncode` set) — e.g. the agent's own idle timeout ended it without
        our `prompt()` ever noticing. `None` means no process is tracked (tests
        inject a fake `spawn` that yields one) and is treated as alive, since
        that case has no way to check and has always been assumed fine."""
        return self._process is None or self._process.returncode is None

    def set_resume_session_id(self, session_id: Optional[str]) -> None:
        """Ask the next `__aenter__` to resume this agent session via load_session.
        Set before the agent spawns (the bridge is built before the .agent is read)."""
        self._resume_session_id = session_id

    async def __aenter__(self) -> "AcpBridge":
        self._cm = self._spawn(self._client, self._executable, self._cwd)
        self._conn, self._process = await self._cm.__aenter__()
        await self._conn.initialize(
            protocol_version=PROTOCOL_VERSION,
            client_capabilities=ClientCapabilities(
                fs=FileSystemCapabilities(read_text_file=False, write_text_file=False)),
            client_info=Implementation(name=self._client_name, version=self._client_version),
        )
        session = await self._open_session()
        # Real ACP session modes (Auto / Manual / Plan / …) first, if the agent
        # has them — this is the RPC an "Auto mode" switch like Cursor's
        # actually lives behind, see `_modes_to_dict`.
        modes = _modes_to_dict(getattr(session, "modes", None))
        if modes:
            self._emit({"type": "modes", "session_id": self._session_id, **modes})
        # Advertise the agent's other options (model / effort / …) so the UI can
        # offer them. A config option whose id is "mode" is the only way "mode"
        # reaches the UI for an agent that *only* implements this mechanism, but
        # would otherwise show a second, conflicting "mode" control alongside the
        # real one above — drop it once real modes exist.
        config_options = getattr(session, "config_options", None)
        if config_options:
            dicts = _config_to_dicts(config_options)
            if modes:
                dicts = [d for d in dicts if d.get("id") != "mode"]
            if dicts:
                self._emit({"type": "config", "session_id": self._session_id,
                            "config_options": dicts})
        return self

    async def _open_session(self) -> Any:
        """Resume the prior agent session when asked, else start a fresh one.

        `load_session` restores the agent's memory of the conversation; it replays
        that history back as session updates, which we suppress (we already have and
        show it). If resuming fails — session expired, cleared, or unsupported — fall
        back to `new_session` so the chat still opens, just without the old memory."""
        resume = self._resume_session_id
        if resume:
            try:
                self._client.suppress = True
                try:
                    loaded = await self._conn.load_session(
                        cwd=self._cwd, session_id=resume, mcp_servers=self._mcp_servers)
                finally:
                    self._client.suppress = False
                # load_session keeps the id we passed (its response carries none).
                self._session_id = resume
                self._emit({"type": "session", "session_id": self._session_id,
                            "resumed": True})
                return loaded if loaded is not None else SimpleNamespace(config_options=None)
            except Exception as e:  # noqa: BLE001 — degrade to a fresh session
                self._client.suppress = False
                self._emit({"type": "resume_failed", "message": str(e)})

        session = await self._conn.new_session(cwd=self._cwd, mcp_servers=self._mcp_servers)
        self._session_id = session.session_id
        self._emit({"type": "session", "session_id": self._session_id})
        return session

    async def __aexit__(self, *exc: Any) -> None:
        if self._cm is not None:
            await self._cm.__aexit__(*exc)

    async def prompt(self, text: str, resources: Optional[list[dict]] = None) -> Any:
        if self._conn is None or self._session_id is None:
            raise RuntimeError("AcpBridge not started (use `async with`)")
        blocks: list[Any] = [TextContentBlock(text=text, type="text")]
        # Attached files (@mentions / drag-drop): resource links the agent reads
        # as context. Each is {"uri": "file://…", "name": str, "mime_type"?: str}.
        for res in resources or []:
            uri = str(res.get("uri") or "").strip()
            if not uri:
                continue
            blocks.append(ResourceContentBlock(
                type="resource_link", uri=uri,
                name=str(res.get("name") or uri.rsplit("/", 1)[-1]),
                mime_type=res.get("mime_type"),
            ))
        try:
            resp = await self._conn.prompt(
                session_id=self._session_id,
                prompt=blocks,
            )
            self._emit({"type": "done", "session_id": self._session_id,
                        "stop_reason": getattr(resp, "stop_reason", None)})
            return resp
        except Exception as e:  # noqa: BLE001 — surface as an event, never crash the caller
            self._emit({"type": "error", "session_id": self._session_id, "message": str(e)})
            raise

    async def cancel(self) -> None:
        if self._conn is not None and self._session_id is not None:
            await self._conn.cancel(self._session_id)

    async def set_config_option(self, config_id: str, value: Any) -> None:
        """Set an agent config option (e.g. config_id='model' value='sonnet')."""
        if self._conn is None or self._session_id is None:
            raise RuntimeError("AcpBridge not started")
        await self._conn.set_config_option(
            config_id=config_id, session_id=self._session_id, value=value,
        )

    async def set_session_mode(self, mode_id: str) -> None:
        """Switch the agent's real ACP session mode (see `_modes_to_dict`) via
        the dedicated `session/set_mode` RPC — not `set_config_option`, which an
        agent that only implements that generic mechanism may silently ignore
        for an id it does not actually treat as a mode switch."""
        if self._conn is None or self._session_id is None:
            raise RuntimeError("AcpBridge not started")
        await self._conn.set_session_mode(
            session_id=self._session_id, mode_id=mode_id,
        )
