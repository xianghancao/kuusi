#!/usr/bin/env python3
"""Kuusi AI — Step 0 ACP spike (throwaway PoC).

Proves the hard link: spawn `claude-agent-acp` via the official `acp` library,
open one session, send one prompt, stream the reply back. No Jupyter, no MCP, no UI.

Run:   python3 acp_spike.py ["your prompt"]
Needs: `npm i -g @zed-industries/claude-agent-acp` and `claude /login`
       (uses the user's Claude subscription — no API key).

Verified 2026-10-23: spawn -> initialize(protocol v1) -> new_session -> prompt ->
streamed reply -> stop_reason=end_turn. See README.md.
"""
from __future__ import annotations

import asyncio
import os
import shutil
import sys
from typing import Any

from acp import PROTOCOL_VERSION, Client, spawn_agent_process
from acp.schema import (
    AgentMessageChunk,
    AgentThoughtChunk,
    AllowedOutcome,
    ClientCapabilities,
    DeniedOutcome,
    FileSystemCapabilities,
    Implementation,
    PermissionOption,
    RequestPermissionResponse,
    TextContentBlock,
    ToolCallUpdate,
)

AGENT_CMD = "claude-agent-acp"


class SpikeClient(Client):
    """Minimal ACP client: print streamed text; auto-answer the few callbacks a
    trivial prompt can trigger. Everything else is intentionally left out.

    This is where the walking skeleton grows: session_update -> block renderer,
    request_permission -> permission panel, usage updates -> usage meter."""

    async def session_update(self, session_id: str, update: Any, **kwargs: Any) -> None:
        if isinstance(update, AgentMessageChunk):
            c = update.content
            print(c.text if isinstance(c, TextContentBlock) else f"<{type(c).__name__}>",
                  end="", flush=True)
        elif isinstance(update, AgentThoughtChunk):
            c = update.content
            if isinstance(c, TextContentBlock):
                print(f"\x1b[2m{c.text}\x1b[0m", end="", flush=True)  # dim = thinking
        # tool-call / plan / usage / mode updates are ignored in the spike

    async def request_permission(self, session_id: str, tool_call: ToolCallUpdate,
                                 options: list[PermissionOption], **kwargs: Any) -> RequestPermissionResponse:
        if options:
            print(f"\n[auto-allow: {tool_call.title!r} -> {options[0].option_id}]", flush=True)
            return RequestPermissionResponse(
                outcome=AllowedOutcome(option_id=options[0].option_id, outcome="selected"))
        return RequestPermissionResponse(outcome=DeniedOutcome(outcome="cancelled"))

    async def write_text_file(self, session_id: str, path: str, content: str, **kwargs: Any):
        raise NotImplementedError("spike: write_text_file not supported")

    async def read_text_file(self, session_id: str, path: str, line=None, limit=None, **kwargs: Any):
        raise NotImplementedError("spike: read_text_file not supported")


async def run(prompt_text: str, cwd: str) -> int:
    if shutil.which(AGENT_CMD) is None:
        print(f"ERROR: {AGENT_CMD} not found. Install: npm i -g @zed-industries/claude-agent-acp",
              file=sys.stderr)
        return 2

    client = SpikeClient()
    async with spawn_agent_process(client, AGENT_CMD, cwd=cwd, env=dict(os.environ)) as (conn, process):
        print(f"[spawned {AGENT_CMD} pid={process.pid}]")
        init = await conn.initialize(
            protocol_version=PROTOCOL_VERSION,
            client_capabilities=ClientCapabilities(
                fs=FileSystemCapabilities(read_text_file=False, write_text_file=False),
            ),
            client_info=Implementation(name="Kuusi AI spike", version="0.0.1"),
        )
        print(f"[initialized; agent protocol_version={getattr(init, 'protocol_version', None)}]")

        session = await conn.new_session(cwd=cwd, mcp_servers=[])
        sid = session.session_id
        print(f"[session {sid}]")
        print(f"[prompt] {prompt_text}")
        print("[reply] ", end="", flush=True)

        resp = await conn.prompt(session_id=sid, prompt=[TextContentBlock(text=prompt_text, type="text")])
        print(f"\n[done; stop_reason={getattr(resp, 'stop_reason', None)}]")
    return 0


def main() -> int:
    prompt_text = sys.argv[1] if len(sys.argv) > 1 else "Say hello in exactly three words, then stop."
    try:
        return asyncio.run(asyncio.wait_for(run(prompt_text, os.getcwd()), timeout=120))
    except asyncio.TimeoutError:
        print("\nERROR: timed out (agent not responding / not authenticated?)", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
