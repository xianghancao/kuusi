"""Tests for ChatSession — no subprocess, no Jupyter; fake agent + list sink.

Run standalone:  python3 jupyterlab_kuusi/ai/test_chat_session.py
"""
from __future__ import annotations

import asyncio
import json
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace

from acp.schema import (  # type: ignore[import-not-found]
    AgentMessageChunk,
    PermissionOption,
    TextContentBlock,
    ToolCallUpdate,
    UsageUpdate,
)
from chat_session import ChatSession  # type: ignore[import-not-found]


def _amc(text: str) -> AgentMessageChunk:
    return AgentMessageChunk(content=TextContentBlock(text=text, type="text"),
                             session_update="agent_message_chunk")


class _FakeOpt:
    def __init__(self, data):
        self._data = data

    def model_dump(self, **kw):
        return self._data


class _StreamConn:
    def __init__(self, client):
        self._c = client
        self.new_session_kwargs = {}
        self.new_session_calls = 0
        self.load_session_kwargs = None
        self.set_config_calls = []
        self.set_session_mode_calls = []

    async def initialize(self, **kw):
        return SimpleNamespace(protocol_version=1)

    async def new_session(self, **kw):
        self.new_session_kwargs = kw
        self.new_session_calls += 1
        return SimpleNamespace(session_id="sess-1", config_options=[
            _FakeOpt({"id": "mode", "name": "Mode", "current_value": "default",
                      "options": [{"value": "default", "name": "Manual"},
                                  {"value": "plan", "name": "Plan"}]}),
        ])

    async def load_session(self, **kw):
        self.load_session_kwargs = kw
        # A real agent replays the prior conversation here; the bridge suppresses it.
        await self._c.session_update(kw.get("session_id"), _amc("OLD replayed text"))
        return SimpleNamespace(config_options=None)

    async def set_config_option(self, config_id, session_id, value, **kw):
        self.set_config_calls.append((config_id, value))

    async def set_session_mode(self, session_id, mode_id, **kw):
        self.set_session_mode_calls.append(mode_id)

    async def prompt(self, session_id, prompt, **kw):
        await self._c.session_update(session_id, _amc("Hello "))
        await self._c.session_update(session_id, _amc("world"))
        await self._c.session_update(session_id, UsageUpdate(used=7, size=200000, session_update="usage_update"))
        return SimpleNamespace(stop_reason="end_turn")

    async def cancel(self, session_id, **kw):
        pass


class _PermConn(_StreamConn):
    def __init__(self, client):
        super().__init__(client)
        self.outcome = None

    async def prompt(self, session_id, prompt, **kw):
        resp = await self._c.request_permission(
            session_id,
            ToolCallUpdate(tool_call_id="t1", title="bash: ls"),
            [PermissionOption(option_id="allow", name="Allow", kind="allow_once")],
        )
        self.outcome = resp.outcome
        await self._c.session_update(session_id, _amc("done"))
        return SimpleNamespace(stop_reason="end_turn")


def _spawn_of(conn_cls):
    made = []

    @asynccontextmanager
    async def spawn(client, executable, cwd):
        conn = conn_cls(client)
        made.append(conn)
        yield conn, None

    return spawn, made


def _read_jsonl(wd: Path):
    return [json.loads(l) for l in (wd / "conversation.jsonl").read_text("utf-8").splitlines() if l.strip()]


def test_prompt_streams_to_sink_and_persists_messages() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        sent: list[dict] = []
        spawn, _made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(wd), spawn=spawn, title="T")
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})
            await s._prompt_task
            await s.close()

        asyncio.run(run())

        kinds = [e["type"] for e in sent]
        # agent_status(available=True) lands between config (end of __aenter__,
        # which advertises session/config) and the prompt's own stream.
        assert kinds == ["session", "config", "agent_status", "text", "text", "usage", "done"]
        # the session advertises the agent's config options (mode/model) to the UI
        cfg = next(e for e in sent if e["type"] == "config")
        assert cfg["config_options"][0]["id"] == "mode"
        assert [o["value"] for o in cfg["config_options"][0]["options"]] == ["default", "plan"]
        msgs = _read_jsonl(wd)
        roles = [m["role"] for m in msgs]
        assert roles == ["user", "assistant"]
        assert msgs[0]["content"]["text"] == "hi"
        assert msgs[1]["content"]["text"] == "Hello world"      # deltas folded into one turn
        assert msgs[1]["usage"]["used"] == 7


def test_permission_roundtrip_resolves_via_frontend() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        sent: list[dict] = []
        spawn, made = _spawn_of(_PermConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "run ls"})
            # wait until the agent has raised the permission request
            for _ in range(100):
                if "t1" in s._pending:
                    break
                await asyncio.sleep(0.005)
            assert "t1" in s._pending, "permission_request never reached the session"
            await s.handle({"action": "permission", "tool_call_id": "t1", "option_id": "allow"})
            await s._prompt_task
            await s.close()
            return made[0]

        conn = asyncio.run(run())

        assert any(e["type"] == "permission_request" and e["tool_call_id"] == "t1" for e in sent)
        # the agent received our "allow" decision
        assert conn.outcome.__class__.__name__ == "AllowedOutcome"
        assert conn.outcome.option_id == "allow"


def test_config_action_sets_option_on_agent() -> None:
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        spawn, made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})  # spawns the agent
            await s._prompt_task
            await s.handle({"action": "config", "config_id": "mode", "value": "plan"})
            await s.close()

        asyncio.run(run())
        assert made[0].set_config_calls == [("mode", "plan")]


def test_mode_action_calls_set_session_mode_not_set_config_option() -> None:
    """The real ACP session-mode RPC (what an "Auto" switch like Cursor's lives
    behind) is a separate action from `config` / `set_config_option` — see
    `acp_bridge.AcpBridge.set_session_mode`."""
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        spawn, made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})  # spawns the agent
            await s._prompt_task
            await s.handle({"action": "mode", "mode_id": "auto"})
            await s.close()

        asyncio.run(run())
        assert made[0].set_session_mode_calls == ["auto"]
        assert made[0].set_config_calls == []


def test_config_action_records_model_in_manifest() -> None:
    """A model choice is remembered so a later open can default back to it."""
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        spawn, made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})  # spawns the agent
            await s._prompt_task
            await s.handle({"action": "config", "config_id": "model", "value": "gpt-5-high"})
            await s.close()

        asyncio.run(run())
        assert made[0].set_config_calls == [("model", "gpt-5-high")]
        assert ab.read_manifest(wd)["model"] == "gpt-5-high"


def test_starting_the_agent_records_agent_id_in_manifest() -> None:
    """Which backend a chat used is remembered, not just the ACP session id."""
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        spawn, _made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(wd), spawn=spawn,
                            agent_id="cursor")
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})  # spawns the agent
            await s._prompt_task
            await s.close()

        asyncio.run(run())
        assert ab.read_manifest(wd)["agent_id"] == "cursor"


def test_list_workspace_action() -> None:
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "a.md").write_text("A", encoding="utf-8")
        (Path(d) / "secret.md").write_text("S", encoding="utf-8")
        wd = Path(d) / "wd"
        sent: list[dict] = []
        spawn, _made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "list_workspace"})
            await s.close()

        asyncio.run(run())
        files = next(e for e in sent if e["type"] == "workspace_files")["files"]
        assert "a.md" in files and "secret.md" in files


def test_resume_from_agent_emits_history() -> None:
    import tempfile
    from pathlib import Path as _P

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        # build a .agent with one user + one assistant message
        wd0 = _P(d) / "wd0"
        ab.init_working_dir(wd0)
        ab.append_message(wd0, {"id": "m1", "role": "user", "content": {"text": "hello"}})
        ab.append_message(wd0, {"id": "m2", "role": "assistant", "content": {"text": "hi there"}})
        agent = str(_P(d) / "chat.agent")
        ab.pack(wd0, agent)

        sent: list[dict] = []
        spawn, _ = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(_P(d) / "wd1"),
                            agent_path=agent, spawn=spawn)
            await s.start()
            await s.close()

        asyncio.run(run())
        hist = next(e for e in sent if e["type"] == "history")
        assert [m["id"] for m in hist["messages"]] == ["m1", "m2"]


def test_history_emitted_before_slow_unpack() -> None:
    """Peek must push history before unpack finishes (blank-UI fix on slow disks)."""
    import tempfile
    import time
    from pathlib import Path as _P

    import agent_bundle as ab  # type: ignore[import-not-found]
    import chat_session as cs  # type: ignore[import-not-found]

    with tempfile.TemporaryDirectory() as d:
        wd0 = _P(d) / "wd0"
        ab.init_working_dir(wd0)
        ab.append_message(wd0, {"id": "m1", "role": "user", "content": {"text": "hello"}})
        agent = str(_P(d) / "chat.agent")
        ab.pack(wd0, agent)

        order: list[str] = []
        real_unpack = cs.unpack

        def slow_unpack(path, wd):
            order.append("unpack")
            time.sleep(0.05)
            return real_unpack(path, wd)

        cs.unpack = slow_unpack  # type: ignore[assignment]
        try:
            sent: list[dict] = []

            def on_event(e: dict) -> None:
                if e.get("type") == "history":
                    order.append("history")
                sent.append(e)

            spawn, _ = _spawn_of(_StreamConn)

            async def run():
                s = ChatSession(on_event, cwd=d, working_dir=str(_P(d) / "wd1"),
                                agent_path=agent, spawn=spawn)
                await s.start()
                await s.close()

            asyncio.run(run())
        finally:
            cs.unpack = real_unpack  # type: ignore[assignment]

        assert order[0] == "history", order
        assert "unpack" in order
        assert [m["id"] for m in next(e for e in sent if e["type"] == "history")["messages"]] == ["m1"]


def test_real_session_id_persisted_to_manifest() -> None:
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        spawn, _made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})  # spawns the agent
            await s._prompt_task
            await s.close()

        asyncio.run(run())
        # The agent's real session id is recorded, distinct from the bundle's own id.
        assert ab.read_manifest(wd).get("agent_session_id") == "sess-1"


def _agent_with_session(ab, d, session_id):
    """Pack a .agent whose manifest records a resumable agent session id."""
    from pathlib import Path as _P
    wd0 = _P(d) / "wd0"
    ab.init_working_dir(wd0)
    ab.append_message(wd0, {"id": "m1", "role": "user", "content": {"text": "hello"}})
    ab.append_message(wd0, {"id": "m2", "role": "assistant", "content": {"text": "hi there"}})
    if session_id:
        ab.set_session_id(wd0, session_id)
    agent = str(_P(d) / "chat.agent")
    ab.pack(wd0, agent)
    return agent


def test_resume_calls_load_session_not_new_session() -> None:
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        agent = _agent_with_session(ab, d, "sess-OLD")
        spawn, made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(Path(d) / "wd1"),
                            agent_path=agent, spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "continue"})  # spawns agent
            await s._prompt_task
            await s.close()

        asyncio.run(run())
        conn = made[0]
        assert conn.load_session_kwargs is not None
        assert conn.load_session_kwargs["session_id"] == "sess-OLD"
        assert conn.new_session_calls == 0  # resumed, did not start fresh


def test_resume_replay_is_suppressed() -> None:
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        agent = _agent_with_session(ab, d, "sess-OLD")
        sent: list[dict] = []
        spawn, _made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(Path(d) / "wd1"),
                            agent_path=agent, spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "continue"})  # triggers load_session
            await s._prompt_task
            await s.close()

        asyncio.run(run())
        # The replayed "OLD replayed text" must not reach the frontend (it would
        # double the transcript the `history` event already showed).
        assert not any(e.get("text") == "OLD replayed text" for e in sent)
        # History is shown exactly once, from the bundle.
        assert sum(1 for e in sent if e["type"] == "history") == 1


def test_resume_falls_back_to_new_session_on_failure() -> None:
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]

    class _NoResumeConn(_StreamConn):
        async def load_session(self, **kw):
            raise RuntimeError("session expired")

    with tempfile.TemporaryDirectory() as d:
        agent = _agent_with_session(ab, d, "sess-OLD")
        sent: list[dict] = []
        spawn, made = _spawn_of(_NoResumeConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(Path(d) / "wd1"),
                            agent_path=agent, spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "continue"})
            await s._prompt_task
            await s.close()

        asyncio.run(run())
        assert made[0].new_session_calls == 1  # degraded to a fresh session
        assert any(e["type"] == "resume_failed" for e in sent)
        assert any(e["type"] == "session" for e in sent)  # chat still opened
        # The prompt still ran after the fallback.
        assert "".join(e["text"] for e in sent if e["type"] == "text") == "Hello world"


def test_persist_does_not_clobber_a_richer_agent() -> None:
    """A stale session (fewer messages) must not overwrite a .agent that a
    concurrent, richer session already saved."""
    import tempfile

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        agent = str(Path(d) / "c.agent")
        # On-disk .agent already has 5 messages (saved by a richer session).
        rich = Path(d) / "rich"
        ab.init_working_dir(rich)
        for i in range(5):
            ab.append_message(rich, {"id": f"m{i}", "role": "user", "content": {"text": str(i)}})
        ab.pack(rich, agent)
        # This session's working dir has only 2 messages (stale).
        stale = Path(d) / "stale"
        ab.init_working_dir(stale)
        for i in range(2):
            ab.append_message(stale, {"id": f"s{i}", "role": "user", "content": {"text": str(i)}})
        spawn, _ = _spawn_of(_StreamConn)
        s = ChatSession(lambda e: None, cwd=d, working_dir=str(stale), agent_path=agent, spawn=spawn)
        wrote = s._persist()
        assert wrote is False  # refused to overwrite
        on_disk = len(ab.load(agent)["conversation"]["messages"])
        assert on_disk == 5  # richer state preserved


def test_stop_agent_emits_stopped_and_allows_restart() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        sent: list[dict] = []
        spawn, made = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "start_agent"})
            assert s._agent_started is True
            await s.handle({"action": "stop_agent"})
            assert s._agent_started is False
            await s.handle({"action": "start_agent"})
            assert s._agent_started is True
            await s.close()

        asyncio.run(run())
        statuses = [e for e in sent if e.get("type") == "agent_status"]
        assert any(e.get("available") is True for e in statuses)
        assert any(e.get("stopped") is True and e.get("available") is False for e in statuses)
        # stop + restart should have spawned twice
        assert len(made) == 2


def test_stuck_agent_recovers_instead_of_hanging_forever() -> None:
    """Reproduces the reported bug: the agent goes completely silent mid-turn
    (its subprocess hung, typically after the chat sat idle for a while) and
    never sends done/error, so without this recovery the frontend is stuck on
    "Working…" forever and every further send silently queues instead of
    showing in the transcript. `_run_prompt` must notice, surface an error,
    and tear the bridge down so the next prompt respawns cleanly."""
    import tempfile

    import chat_session as cs  # type: ignore[import-not-found]

    class _HangingConn(_StreamConn):
        async def prompt(self, session_id, prompt, **kw):
            await asyncio.Future()  # never resolves — a stuck agent

    orig_timeout, orig_poll = cs._STUCK_AGENT_TIMEOUT, cs._STUCK_AGENT_POLL
    cs._STUCK_AGENT_TIMEOUT = 0.05
    cs._STUCK_AGENT_POLL = 0.01
    try:
        with tempfile.TemporaryDirectory() as d:
            wd = Path(d) / "wd"
            sent: list[dict] = []
            spawn, made = _spawn_of(_HangingConn)

            async def run():
                s = ChatSession(sent.append, cwd=d, working_dir=str(wd), spawn=spawn)
                await s.start()
                await s.handle({"action": "prompt", "text": "hi"})
                await s._prompt_task
                return s

            s = asyncio.run(run())
    finally:
        cs._STUCK_AGENT_TIMEOUT = orig_timeout
        cs._STUCK_AGENT_POLL = orig_poll

    assert len(made) == 1  # only the one (hung) agent — no runaway respawns
    # Recovered: the stale bridge is torn down, so the *next* prompt spawns fresh.
    assert s._agent_started is False
    assert any(
        e["type"] == "error" and "unresponsive" in e.get("message", "")
        for e in sent
    )
    # The turn-ending busy state must clear too (done/error both would on the
    # frontend; here just confirm the server side reset cleanly).
    assert s._prompt_task.done()


def test_ensure_agent_respawns_when_process_already_exited() -> None:
    """The agent's own idle timeout can end the subprocess between turns,
    with nothing telling `_run_prompt` about it (no prompt() call was even in
    flight). `_ensure_agent` must notice via `AcpBridge.is_alive` and respawn
    instead of trying to talk to a dead process."""
    import tempfile
    from contextlib import asynccontextmanager
    from types import SimpleNamespace

    process = SimpleNamespace(returncode=None)

    @asynccontextmanager
    async def spawn(client, executable, cwd):
        conn = _StreamConn(client)
        yield conn, process

    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        sent: list[dict] = []

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(wd), spawn=spawn)
            await s.start()
            await s.handle({"action": "start_agent"})
            assert s._agent_started is True
            process.returncode = 1  # the subprocess exited on its own
            await s.handle({"action": "prompt", "text": "hi"})
            await s._prompt_task
            await s.close()

        asyncio.run(run())
        # Two agent_status(available=True) means two spawns: the stale bridge
        # was dropped and a fresh one spawned to serve the prompt.
        spawns = [e for e in sent if e.get("type") == "agent_status" and e.get("available") is True]
        assert len(spawns) == 2


def test_save_action_packs_to_agent() -> None:
    import tempfile
    from pathlib import Path as _P

    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        agent = str(_P(d) / "out.agent")
        wd = _P(d) / "wd"
        sent: list[dict] = []
        spawn, _ = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(sent.append, cwd=d, working_dir=str(wd), agent_path=agent, spawn=spawn)
            await s.start()
            await s.handle({"action": "prompt", "text": "remember this"})
            await s._prompt_task
            await s.handle({"action": "save"})
            await s.close()

        asyncio.run(run())
        assert any(e["type"] == "saved" for e in sent)
        got = ab.load(agent)
        roles = [m["role"] for m in got["conversation"]["messages"]]
        assert "user" in roles and "assistant" in roles


def test_closing_leaves_an_unreadable_agent_file_alone() -> None:
    """Damaged, or not fully synced yet: opening and closing it wrote an empty
    chat over it."""
    with tempfile.TemporaryDirectory() as d:
        agent = Path(d) / "c.agent"
        agent.write_bytes(b"PK\x03\x04 only half of a chat")
        before = agent.read_bytes()
        spawn, _ = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(Path(d) / "wd"),
                            agent_path=str(agent), spawn=spawn)
            message = ""
            try:
                await s.start()
            except Exception as e:  # noqa: BLE001
                message = str(e)
            await s.close()
            return message

        message = asyncio.run(run())
        assert "could not be read" in message
        assert agent.read_bytes() == before


def test_closing_before_the_chat_is_open_keeps_its_file() -> None:
    """A tab closed at once: what is unpacked by then is not the whole chat."""
    import agent_bundle as ab  # type: ignore[import-not-found]
    with tempfile.TemporaryDirectory() as d:
        agent = Path(_agent_with_session(ab, d, None))
        before = agent.read_bytes()
        spawn, _ = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(Path(d) / "wd"),
                            agent_path=str(agent), spawn=spawn)
            await s.close()

        asyncio.run(run())
        assert agent.read_bytes() == before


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


def test_save_after_rename_goes_to_new_path_and_old_is_not_recreated() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        old = Path(d) / "old.agent"
        new = Path(d) / "new.agent"
        spawn, _ = _spawn_of(_StreamConn)

        async def run():
            s = ChatSession(lambda e: None, cwd=d, working_dir=str(wd), spawn=spawn,
                            agent_path=str(old), title="T")
            await s.start()
            await s.handle({"action": "prompt", "text": "hi"})
            await s._prompt_task
            await s.handle({"action": "save", "silent": True})
            assert old.is_file()
            # JupyterLab renames the file, then tells the session.
            old.rename(new)
            s.set_agent_path(str(new))
            await s.handle({"action": "save", "silent": True})  # the 30 s autosave
            await s.close()  # and the save on close

        asyncio.run(run())

        assert new.is_file()
        assert not old.exists(), "the old name was recreated beside the renamed file"
