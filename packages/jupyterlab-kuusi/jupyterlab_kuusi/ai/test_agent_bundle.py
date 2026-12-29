"""Tests for the `.agent` bundle I/O.

Run standalone:  python3 -I jupyterlab_kuusi/ai/test_agent_bundle.py
Or under pytest:  pytest jupyterlab_kuusi/ai/test_agent_bundle.py
"""
from __future__ import annotations

import tempfile
import zipfile
from pathlib import Path

from agent_bundle import (  # type: ignore[import-not-found]
    append_message,
    init_working_dir,
    load,
    new_manifest,
    pack,
    peek_conversation,
    peek_manifest,
    read_manifest,
    set_agent_id,
    set_environment,
    set_model,
    set_session_id,
    unpack,
    write_artifact,
)

PNG = bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) + b"\x00\x01\x02bin\xff"


def test_working_dir_roundtrip() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd, manifest=new_manifest(title="Paper"))
        append_message(wd, {"id": "m1", "role": "user", "content": {"text": "héllo"}})
        append_message(wd, {"id": "m2", "role": "assistant", "content": {"text": "hi"},
                            "artifacts_refs": ["code/p.py", "media/c.png"]})
        write_artifact(wd, "code/p.py", "print('héllo')")
        write_artifact(wd, "media/c.png", PNG)
        set_environment(wd, {"workspace.json": {"root": "./", "exclude": [], "associated_document": None}})

        out = Path(d) / "demo.agent"
        pack(wd, out)
        got = load(out)

        assert got["manifest"]["title"] == "Paper"
        assert [m["id"] for m in got["conversation"]["messages"]] == ["m1", "m2"]
        assert got["conversation"]["messages"][0]["content"]["text"] == "héllo"
        assert got["artifacts"]["code/p.py"] == "print('héllo')"           # text
        assert got["artifacts"]["media/c.png"] == PNG                       # binary byte-for-byte
        assert got["environment"]["workspace.json"]["root"] == "./"


def test_unpack_then_append_then_repack() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd1 = Path(d) / "wd1"
        init_working_dir(wd1)
        append_message(wd1, {"id": "m1", "role": "user", "content": {"text": "a"}})
        out1 = Path(d) / "a.agent"
        pack(wd1, out1)

        wd2 = Path(d) / "wd2"
        unpack(out1, wd2)
        assert (wd2 / "conversation.jsonl").exists(), "unpack must prime the jsonl hot path"
        append_message(wd2, {"id": "m2", "role": "assistant", "content": {"text": "b"}})
        out2 = Path(d) / "b.agent"
        pack(wd2, out2)

        got = load(out2)
        assert [m["id"] for m in got["conversation"]["messages"]] == ["m1", "m2"]


def test_pack_is_atomic_no_temp_leftover() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd)
        append_message(wd, {"id": "m1", "role": "user", "content": {"text": "x"}})
        out = Path(d) / "sub" / "x.agent"
        pack(wd, out)
        assert out.exists()
        # only the bundle should remain in its dir
        assert [p.name for p in out.parent.iterdir()] == ["x.agent"]


def test_load_prefers_jsonl_over_packed_json() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd)
        append_message(wd, {"id": "packed", "role": "user", "content": {"text": "x"}})
        out = Path(d) / "x.agent"
        pack(wd, out)
        # inject a newer jsonl line directly into the bundle
        with zipfile.ZipFile(out, "a") as z:
            z.writestr("conversation.jsonl",
                       '{"id": "live", "role": "assistant", "content": {"text": "y"}}\n')
        got = load(out)
        assert got["conversation"]["messages"][0]["id"] == "live"


def test_unpack_rejects_path_escape() -> None:
    with tempfile.TemporaryDirectory() as d:
        evil = Path(d) / "evil.agent"
        with zipfile.ZipFile(evil, "w") as z:
            z.writestr("manifest.json", "{}")
            z.writestr("conversation.json", '{"messages": []}')
            z.writestr("artifacts/../../escape.txt", "pwned")
        wd = Path(d) / "wd"
        raised = False
        try:
            unpack(evil, wd)
        except ValueError:
            raised = True
        assert raised, "unpack must reject a member path that escapes the working dir"




def test_peek_conversation_reads_zip_without_extract() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd)
        append_message(wd, {"id": "m1", "role": "user", "content": {"text": "hello"}})
        append_message(wd, {"id": "m2", "role": "assistant", "content": {"text": "hi"}})
        out = Path(d) / "chat.agent"
        pack(wd, out)
        msgs = peek_conversation(out)
        assert [m["id"] for m in msgs] == ["m1", "m2"]
        assert msgs[0]["content"]["text"] == "hello"


def test_set_session_id_records_resumable_id_through_pack() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd, manifest=new_manifest(title="Chat"))
        # The bundle's own id is a placeholder; agent_session_id starts absent.
        assert read_manifest(wd).get("agent_session_id") is None
        set_session_id(wd, "sess-REAL")
        assert read_manifest(wd)["agent_session_id"] == "sess-REAL"
        # It survives a pack -> unpack round-trip, so a later open can resume.
        agent = str(Path(d) / "chat.agent")
        pack(wd, agent)
        wd2 = Path(d) / "wd2"
        unpack(agent, wd2)
        assert read_manifest(wd2)["agent_session_id"] == "sess-REAL"


def test_set_agent_id_and_model_survive_peek_manifest() -> None:
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd, manifest=new_manifest(title="Chat"))
        assert read_manifest(wd).get("agent_id") is None
        assert read_manifest(wd).get("model") is None
        set_agent_id(wd, "cursor")
        set_model(wd, "gpt-5-high")
        m = read_manifest(wd)
        assert m["agent_id"] == "cursor"
        assert m["model"] == "gpt-5-high"
        agent = str(Path(d) / "chat.agent")
        pack(wd, agent)
        # peek_manifest reads the packed ZIP directly, without a full unpack —
        # this is what the pre-connect "last used backend/model" lookup calls.
        peeked = peek_manifest(agent)
        assert peeked["agent_id"] == "cursor"
        assert peeked["model"] == "gpt-5-high"


def test_peek_manifest_on_bundle_without_one_is_empty() -> None:
    with tempfile.TemporaryDirectory() as d:
        agent = Path(d) / "empty.agent"
        with zipfile.ZipFile(agent, "w") as z:
            z.writestr("conversation.json", "{}")
        assert peek_manifest(agent) == {}


def test_unusual_line_breaks_in_a_message_survive() -> None:
    """Pasted text can hold U+2028 and U+0085. JSON leaves them as they are, and
    str.splitlines() breaks there: the chat could then never be saved again."""
    text = "one\u2028two\u2029three\x85four\nfive\r\nsix"
    with tempfile.TemporaryDirectory() as d:
        wd = Path(d) / "wd"
        init_working_dir(wd)
        append_message(wd, {"id": "m1", "role": "user", "content": {"text": text}})
        append_message(wd, {"id": "m2", "role": "assistant", "content": {"text": "ok"}})
        out = Path(d) / "chat.agent"
        pack(wd, out)
        unpack(out, Path(d) / "wd2")
        pack(Path(d) / "wd2", out)
        msgs = peek_conversation(out)
        assert [m["id"] for m in msgs] == ["m1", "m2"]
        assert msgs[0]["content"]["text"] == text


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
