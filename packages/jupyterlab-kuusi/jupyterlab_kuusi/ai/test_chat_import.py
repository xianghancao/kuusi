"""Tests for `.chat` -> `.agent` import. Run: python3 jupyterlab_kuusi/ai/test_chat_import.py"""
from __future__ import annotations

import json
import tempfile
from pathlib import Path

from agent_bundle import read_conversation  # type: ignore[import-not-found]
from chat_import import import_chat_file, import_messages, map_message  # type: ignore[import-not-found]

# A realistic `.chat` snapshot (structure per docs/kuusi-ai-spec.md).
CHAT = {
    "workspace": {"root": "./", "exclude": []},
    "associated_document": None,
    "messages": [
        {"id": "u1", "body": "List the core papers", "time": 1792578632.0,
         "sender": "0a829a0ce7bd4e16b5c2d6f8ec230c71", "type": "msg"},
        {"id": "a1", "body": "Found the literatures directory.", "time": 1792578650.0,
         "sender": "jupyter-ai-personas::jupyter_ai_acp_client::ClaudeAcpPersona",
         "type": "msg", "mentions": []},
        {"id": "a2", "body": "",
         "sender": "jupyter-ai-personas::jupyter_ai_acp_client::ClaudeAcpPersona",
         "metadata": {"tool_calls": [
             {"tool_call_id": "toolu_01", "title": "find literatures -name '*.pdf'",
              "kind": "execute", "status": "completed",
              "raw_input": {"command": "find ..."}, "raw_output": "a.pdf\nb.pdf"}]}},
        {"id": "sys", "body": "", "sender": "x", "type": "msg"},  # empty, no tools -> skipped
    ],
}


def test_user_vs_assistant_role() -> None:
    u = map_message(CHAT["messages"][0])
    a = map_message(CHAT["messages"][1])
    assert u["role"] == "user" and u["content"]["text"] == "List the core papers"
    assert u["timestamp"] == 1792578632.0
    assert a["role"] == "assistant"


def test_tool_call_mapping() -> None:
    m = map_message(CHAT["messages"][2])
    assert m["role"] == "assistant"
    assert m["content"]["text"] == ""
    tc = m["tool_calls"][0]
    assert tc["id"] == "toolu_01"
    assert tc["name"] == "find literatures -name '*.pdf'"
    assert tc["args"] == {"command": "find ..."}
    assert tc["result"] == "a.pdf\nb.pdf"


def test_empty_message_is_skipped() -> None:
    assert map_message(CHAT["messages"][3]) is None
    msgs = import_messages(CHAT)
    assert [m["id"] for m in msgs] == ["u1", "a1", "a2"]  # 'sys' dropped


def test_import_file_materializes_working_dir() -> None:
    with tempfile.TemporaryDirectory() as d:
        chat_path = Path(d) / "c.chat"
        chat_path.write_text(json.dumps(CHAT), encoding="utf-8")
        wd = Path(d) / "wd"
        imported = import_chat_file(chat_path, wd, title="T")
        assert [m["id"] for m in imported] == ["u1", "a1", "a2"]
        conv = read_conversation(wd)
        assert [m["role"] for m in conv["messages"]] == ["user", "assistant", "assistant"]
        assert conv["messages"][2]["tool_calls"][0]["id"] == "toolu_01"


def test_tolerates_garbage() -> None:
    assert import_messages({}) == []
    assert import_messages({"messages": "nope"}) == []
    assert map_message({"type": "space"}) is None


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
