"""Kuusi AI — websocket glue (Jupyter Server).

This is the *glue* layer, so it may import jupyter_server / tornado. All session
logic lives in `chat_session.ChatSession` (AC-1 core, no Jupyter). One websocket
connection maps to one chat session.

Route (registered by server_extension): `<base_url>/kuusi-ai/session`
Query args: `cwd` (workspace root, default = server root), `agent` (path to pack a
`.agent` into on close), `title`.

Frontend → server JSON: {"action":"prompt","text"} | {"action":"permission",
"tool_call_id","option_id"} | {"action":"cancel"}
Server → frontend JSON: the ChatSession event stream (see acp_bridge).
"""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import tempfile
from typing import Any

from jupyter_server.base.handlers import JupyterHandler
from jupyter_server.base.websocket import WebSocketMixin
import tornado.web
from tornado.websocket import WebSocketHandler

from .agent_bundle import peek_manifest
from .chat_session import ChatSession

# Allowlisted ACP agent backends. The frontend sends only a backend *id* (e.g.
# "cursor"); the executable argv is resolved here, never passed in by the client,
# so a websocket can never spawn an arbitrary command. All of these speak ACP, so
# the rest of the stack (acp_bridge, permission flow, block insertion) is unchanged.
AI_AGENTS = {
    "claude": ["claude-agent-acp"],
    "cursor": ["cursor-agent", "acp"],
    # Antigravity CLI (`agy`) speaks ACP natively. It replaced Gemini CLI, which Google
    # no longer lets personal accounts use.
    "antigravity": ["agy", "acp"],
    # OpenAI Codex via the ACP adapter package (`npm i -g @agentclientprotocol/codex-acp`).
    "codex": ["codex-acp"],
    # GitHub Copilot CLI's ACP server (public preview): `copilot --acp --stdio`.
    "copilot": ["copilot", "--acp", "--stdio"],
    # OpenCode speaks ACP over stdio: `opencode acp`.
    "opencode": ["opencode", "acp"],
}
DEFAULT_AGENT = "claude"


class KuusiAiChatHandler(WebSocketMixin, WebSocketHandler, JupyterHandler):
    """One websocket == one chat session."""

    def open(self, *args: Any, **kwargs: Any) -> None:  # noqa: A003
        root = getattr(self.contents_manager, "root_dir", None) or os.getcwd()

        cwd = self.get_query_argument("cwd", default=root)
        if not os.path.isabs(cwd):
            cwd = os.path.join(root, cwd)

        agent_path = self.get_query_argument("agent", default=None)
        if agent_path and not os.path.isabs(agent_path):
            agent_path = os.path.join(root, agent_path)

        agent_id = self.get_query_argument("agent_id", default=DEFAULT_AGENT)
        executable = AI_AGENTS.get(agent_id, AI_AGENTS[DEFAULT_AGENT])

        self._working_dir = tempfile.mkdtemp(prefix="kuusi-agent-")
        self._session = ChatSession(
            self._send_json,
            cwd=cwd,
            working_dir=self._working_dir,
            agent_path=agent_path,
            executable=executable,
            title=self.get_query_argument("title", default="Untitled"),
            agent_id=agent_id,
        )
        self._ready = asyncio.ensure_future(self._session.start())
        self.log.info("Kuusi AI chat session opened (cwd=%s, agent=%s, backend=%s)",
                      cwd, agent_path, agent_id)

    def _send_json(self, event: dict) -> None:
        try:
            self.write_message(json.dumps(event))
        except Exception:  # noqa: BLE001 — socket may be closing
            pass

    async def on_message(self, message: str) -> None:
        try:
            data = json.loads(message)
        except (TypeError, ValueError):
            return
        if data.get("action") == "rename":
            # The `.agent` file was renamed in JupyterLab: point the session at it.
            root = getattr(self.contents_manager, "root_dir", None) or os.getcwd()
            new_path = data.get("path")
            if isinstance(new_path, str) and new_path:
                if not os.path.isabs(new_path):
                    new_path = os.path.join(root, new_path)
                session = getattr(self, "_session", None)
                if session is not None:
                    session.set_agent_path(new_path)
            return
        try:
            await self._ready
            await self._session.handle(data)
        except Exception as e:  # noqa: BLE001 — never let one message kill the socket
            self.log.exception("Kuusi AI: error handling message")
            self._send_json({"type": "error", "message": str(e)})

    def on_close(self) -> None:
        session = getattr(self, "_session", None)
        if session is not None:
            asyncio.ensure_future(session.close())


def agent_install_status() -> dict:
    """Which agents' executables are on this server's PATH — the same check the
    chat session makes before it spawns one. Says nothing about being signed in."""
    return {
        agent_id: {
            "binary": argv[0],
            "installed": shutil.which(argv[0]) is not None,
        }
        for agent_id, argv in AI_AGENTS.items()
    }


class KuusiAiAgentsHandler(JupyterHandler):
    """Install status of every agent, for the backend picker. Read-only; never
    spawns an agent."""

    @tornado.web.authenticated
    async def get(self) -> None:
        self.finish(json.dumps({"agents": agent_install_status()}))


class KuusiAiManifestHandler(JupyterHandler):
    """Peek a `.agent` file's manifest before the websocket connects, so the
    frontend can open on the same backend/model this chat last used instead of
    the globally configured default. Read-only; never spawns an agent."""

    async def get(self) -> None:
        root = getattr(self.contents_manager, "root_dir", None) or os.getcwd()
        agent_path = self.get_query_argument("agent", default=None)
        if not agent_path:
            self.set_status(400)
            self.finish(json.dumps({"error": "missing 'agent' query argument"}))
            return
        if not os.path.isabs(agent_path):
            agent_path = os.path.join(root, agent_path)
        if not os.path.isfile(agent_path):
            self.finish(json.dumps({}))
            return
        try:
            manifest = peek_manifest(agent_path)
        except Exception:  # noqa: BLE001 — a bad/partial zip must not 500 the open
            manifest = {}
        self.finish(json.dumps({
            "agent_id": manifest.get("agent_id"),
            "model": manifest.get("model"),
        }))
