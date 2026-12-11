"""Tests for the ACP bridge — no subprocess, driven by a fake connection.

Run standalone:  python3 jupyterlab_kuusi/ai/test_acp_bridge.py
Or under pytest:  pytest jupyterlab_kuusi/ai/test_acp_bridge.py
"""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace

from acp.schema import (  # type: ignore[import-not-found]
    AgentMessageChunk,
    AgentThoughtChunk,
    AllowedOutcome,
    DeniedOutcome,
    PermissionOption,
    TextContentBlock,
    ToolCallStart,
    ToolCallUpdate,
    UsageUpdate,
)

from acp_bridge import AcpBridge, AcpEventClient  # type: ignore[import-not-found]


def _amc(text: str) -> AgentMessageChunk:
    return AgentMessageChunk(content=TextContentBlock(text=text, type="text"),
                             session_update="agent_message_chunk")


# --------------------------------------------------------------------------- #
# AcpEventClient (pure translation)
# --------------------------------------------------------------------------- #
def test_event_client_maps_updates_to_events() -> None:
    events: list[dict] = []
    client = AcpEventClient(events.append)

    async def drive() -> None:
        await client.session_update("s", _amc("Hello "))
        await client.session_update("s", AgentThoughtChunk(
            content=TextContentBlock(text="thinking", type="text"),
            session_update="agent_thought_chunk"))
        await client.session_update("s", ToolCallStart(
            tool_call_id="t1", title="ls", kind="execute", status="pending",
            session_update="tool_call"))
        await client.session_update("s", UsageUpdate(used=12, size=200000, session_update="usage_update"))

    asyncio.run(drive())
    kinds = [e["type"] for e in events]
    assert kinds == ["text", "thought", "tool_call", "usage"]
    assert events[0]["text"] == "Hello "
    assert events[2]["tool_call_id"] == "t1" and events[2]["phase"] == "start"
    assert events[3]["used"] == 12 and events[3]["size"] == 200000


def test_event_client_permission_allow_and_deny() -> None:
    tc = ToolCallUpdate(tool_call_id="t1", title="bash: rm -rf")
    opts = [PermissionOption(option_id="allow", name="Allow", kind="allow_once"),
            PermissionOption(option_id="reject", name="Reject", kind="reject_once")]

    async def resolve_allow(event: dict) -> str:
        assert event["type"] == "permission_request"
        assert event["title"] == "bash: rm -rf"
        return "allow"

    async def resolve_none(_event: dict):
        return None

    async def run(resolver):
        events: list[dict] = []
        client = AcpEventClient(events.append, resolver)
        resp = await client.request_permission("s", tc, opts)
        return resp, events

    resp_allow, ev_allow = asyncio.run(run(resolve_allow))
    assert isinstance(resp_allow.outcome, AllowedOutcome)
    assert resp_allow.outcome.option_id == "allow"
    assert ev_allow[0]["type"] == "permission_request"
    assert [o["option_id"] for o in ev_allow[0]["options"]] == ["allow", "reject"]

    resp_deny, _ = asyncio.run(run(resolve_none))
    assert isinstance(resp_deny.outcome, DeniedOutcome)


# --------------------------------------------------------------------------- #
# AcpBridge (orchestration) with a fake connection — no subprocess
# --------------------------------------------------------------------------- #
class _FakeConn:
    """Stands in for a ClientSideConnection; drives the client like a real agent."""

    def __init__(self, client: AcpEventClient) -> None:
        self._client = client
        self.initialized = False
        self.cancelled = False
        self.new_session_called = False
        self.load_session_kwargs = None
        self.set_session_mode_kwargs = None

    async def initialize(self, **kwargs):
        self.initialized = True
        return SimpleNamespace(protocol_version=1)

    async def new_session(self, **kwargs):
        self.new_session_called = True
        return SimpleNamespace(session_id="sess-1")

    async def load_session(self, **kwargs):
        self.load_session_kwargs = kwargs
        # Real agents replay prior turns here; the bridge must suppress these.
        await self._client.session_update(kwargs.get("session_id"), _amc("replayed"))
        return SimpleNamespace(config_options=None)

    async def prompt(self, session_id, prompt, **kwargs):
        self.last_prompt = prompt
        await self._client.session_update(session_id, _amc("Hello "))
        await self._client.session_update(session_id, _amc("world"))
        await self._client.session_update(session_id,
                                           UsageUpdate(used=5, size=200000, session_update="usage_update"))
        return SimpleNamespace(stop_reason="end_turn")

    async def cancel(self, session_id, **kwargs):
        self.cancelled = True

    async def set_session_mode(self, **kwargs):
        self.set_session_mode_kwargs = kwargs


def _fake_spawn_factory():
    conns: list[_FakeConn] = []

    @asynccontextmanager
    async def fake_spawn(client, executable, cwd):
        conn = _FakeConn(client)
        conns.append(conn)
        yield conn, None

    return fake_spawn, conns


def test_bridge_start_prompt_emits_stream_and_done() -> None:
    events: list[dict] = []
    fake_spawn, conns = _fake_spawn_factory()

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".",
                             spawn=fake_spawn) as bridge:
            assert bridge.session_id == "sess-1"
            await bridge.prompt("hi")

    asyncio.run(run())

    assert conns[0].initialized is True
    kinds = [e["type"] for e in events]
    assert kinds == ["session", "text", "text", "usage", "done"]
    assert "".join(e["text"] for e in events if e["type"] == "text") == "Hello world"
    assert events[-1]["stop_reason"] == "end_turn"


def test_bridge_is_alive_with_no_tracked_process_defaults_true() -> None:
    """Fakes `yield conn, None` (no process to check) — treated as alive, since
    that is the only thing every existing fake-driven test has ever assumed."""
    fake_spawn, _conns = _fake_spawn_factory()

    async def run() -> bool:
        async with AcpBridge(lambda e: None, executable=["fake-agent"], cwd=".",
                             spawn=fake_spawn) as bridge:
            return bridge.is_alive

    assert asyncio.run(run()) is True


def test_bridge_is_alive_reflects_process_returncode() -> None:
    """Once the real subprocess has exited (returncode set), `is_alive` must
    say so — this is how `ChatSession._ensure_agent` notices an agent that
    died on its own (e.g. its own idle timeout) and respawns instead of
    talking to a dead process."""
    process = SimpleNamespace(returncode=None)

    @asynccontextmanager
    async def fake_spawn(client, executable, cwd):
        conn = _FakeConn(client)
        yield conn, process

    async def run() -> AcpBridge:
        bridge = AcpBridge(lambda e: None, executable=["fake-agent"], cwd=".",
                            spawn=fake_spawn)
        await bridge.__aenter__()
        return bridge

    bridge = asyncio.run(run())
    assert bridge.is_alive is True
    process.returncode = 1
    assert bridge.is_alive is False


def test_bridge_resume_uses_load_session_and_suppresses_replay() -> None:
    events: list[dict] = []
    fake_spawn, conns = _fake_spawn_factory()

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".",
                             spawn=fake_spawn, resume_session_id="sess-OLD") as bridge:
            assert bridge.session_id == "sess-OLD"

    asyncio.run(run())
    assert conns[0].load_session_kwargs["session_id"] == "sess-OLD"
    assert conns[0].new_session_called is False
    # The replayed history was swallowed, not emitted.
    assert not any(e.get("text") == "replayed" for e in events)
    session_evts = [e for e in events if e["type"] == "session"]
    assert session_evts and session_evts[0].get("resumed") is True


def test_bridge_resume_failure_falls_back_to_new_session() -> None:
    events: list[dict] = []

    @asynccontextmanager
    async def spawn(client, executable, cwd):
        conn = _FakeConn(client)

        async def boom(**kw):
            raise RuntimeError("expired")

        conn.load_session = boom  # type: ignore[assignment]
        yield conn, None

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".",
                             spawn=spawn, resume_session_id="sess-OLD") as bridge:
            assert bridge.session_id == "sess-1"  # fresh session id

    asyncio.run(run())
    assert any(e["type"] == "resume_failed" for e in events)
    assert any(e["type"] == "session" and not e.get("resumed") for e in events)


def test_bridge_prompt_attaches_resource_links() -> None:
    from acp.schema import ResourceContentBlock, TextContentBlock
    events: list[dict] = []
    fake_spawn, conns = _fake_spawn_factory()

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".",
                             spawn=fake_spawn) as bridge:
            await bridge.prompt("look at this", resources=[
                {"uri": "file:///w/a.py", "name": "a.py", "mime_type": "text/x-python"},
                {"uri": ""},  # skipped
            ])

    asyncio.run(run())
    blocks = conns[0].last_prompt
    assert isinstance(blocks[0], TextContentBlock) and blocks[0].text == "look at this"
    links = [b for b in blocks if isinstance(b, ResourceContentBlock)]
    assert len(links) == 1
    assert links[0].uri == "file:///w/a.py" and links[0].name == "a.py"
    assert links[0].type == "resource_link"


def test_bridge_reports_real_session_modes_and_filters_redundant_config_option() -> None:
    """Session modes (the dedicated `session/set_mode` RPC — what an "Auto"
    switch like Cursor's lives behind) are their own ACP mechanism, separate
    from `config_options`. When an agent reports both, a config option whose
    id is "mode" is redundant with — and would otherwise show a second,
    conflicting control next to — the real one, so the bridge drops it."""
    from acp.schema import (
        SessionConfigOptionSelect,
        SessionConfigSelectOption,
        SessionMode,
        SessionModeState,
    )

    events: list[dict] = []

    @asynccontextmanager
    async def spawn(client, executable, cwd):
        conn = _FakeConn(client)

        async def new_session(**kwargs):
            conn.new_session_called = True
            return SimpleNamespace(
                session_id="sess-1",
                modes=SessionModeState(
                    current_mode_id="manual",
                    available_modes=[
                        SessionMode(id="manual", name="Manual"),
                        SessionMode(id="auto", name="Auto"),
                    ],
                ),
                config_options=[
                    SessionConfigOptionSelect(
                        id="mode", name="Mode", current_value="default",
                        options=[SessionConfigSelectOption(value="default", name="Default")],
                    ),
                    SessionConfigOptionSelect(
                        id="model", name="Model", current_value="sonnet",
                        options=[SessionConfigSelectOption(value="sonnet", name="Sonnet")],
                    ),
                ],
            )

        conn.new_session = new_session  # type: ignore[assignment]
        yield conn, None

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".", spawn=spawn):
            pass

    asyncio.run(run())

    modes_evts = [e for e in events if e["type"] == "modes"]
    assert modes_evts, "no modes event emitted"
    assert modes_evts[0]["current_mode_id"] == "manual"
    assert [m["id"] for m in modes_evts[0]["available_modes"]] == ["manual", "auto"]

    config_evts = [e for e in events if e["type"] == "config"]
    assert config_evts, "no config event emitted"
    config_ids = [o["id"] for o in config_evts[0]["config_options"]]
    assert config_ids == ["model"]  # "mode" dropped — the real modes event covers it


def test_bridge_no_real_modes_keeps_mode_config_option() -> None:
    """An agent with no real session modes (e.g. the committed fixture in
    test_chat_session.py) still gets its "mode" config option through — the
    filter above must not fire when there is nothing for it to be redundant
    with."""
    from acp.schema import SessionConfigOptionSelect, SessionConfigSelectOption

    events: list[dict] = []

    @asynccontextmanager
    async def spawn(client, executable, cwd):
        conn = _FakeConn(client)

        async def new_session(**kwargs):
            return SimpleNamespace(
                session_id="sess-1",
                config_options=[
                    SessionConfigOptionSelect(
                        id="mode", name="Mode", current_value="default",
                        options=[SessionConfigSelectOption(value="default", name="Default")],
                    ),
                ],
            )

        conn.new_session = new_session  # type: ignore[assignment]
        yield conn, None

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".", spawn=spawn):
            pass

    asyncio.run(run())

    assert not [e for e in events if e["type"] == "modes"]
    config_evts = [e for e in events if e["type"] == "config"]
    assert [o["id"] for o in config_evts[0]["config_options"]] == ["mode"]


def test_bridge_set_session_mode_calls_connection() -> None:
    events: list[dict] = []
    fake_spawn, conns = _fake_spawn_factory()

    async def run() -> None:
        async with AcpBridge(events.append, executable=["fake-agent"], cwd=".",
                             spawn=fake_spawn) as bridge:
            await bridge.set_session_mode("auto")

    asyncio.run(run())
    assert conns[0].set_session_mode_kwargs == {"session_id": "sess-1", "mode_id": "auto"}


def test_bridge_prompt_before_start_raises() -> None:
    bridge = AcpBridge(lambda e: None, executable=["fake-agent"])
    raised = False
    try:
        asyncio.run(bridge.prompt("hi"))
    except RuntimeError:
        raised = True
    assert raised


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    failed = 0
    for fn in fns:
        try:
            fn()
            print(f"✔ {fn.__name__}")
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"✘ {fn.__name__}: {e!r}")
    print(f"\n{len(fns) - failed}/{len(fns)} passed")
    raise SystemExit(1 if failed else 0)
