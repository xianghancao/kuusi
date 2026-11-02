# Agent Specification v1.1 (`.agent`)

> **Universal Agent Session Bundle Standard** — An open, transparent, and lightweight bundle format for human-AI interaction history, thinking process, environment states, and generated artifacts.

---

## 🆕 What's new in v1.1

* **Live working directory vs. packed bundle** — a session is edited as an *unpacked directory* with an append-only `conversation.jsonl` hot log; the `.agent` ZIP is a **checkpoint/export**, written atomically. (ZIP is a poor target for per-token/per-message writes, and a half-written ZIP is unreadable.)
* **`usage`** — per-message and session-rollup token/context/cost, so a usage meter survives reload.
* **`environment/workspace.json`** — workspace root, exclude globs, associated document.
* **`environment/permissions.json`** — path allow-lists and the user's approval decision log (schema now defined).
* **Security Considerations** — imported bundles carry executable MCP commands and code; treated as untrusted.
* **Reference implementation fixes** — binary artifacts are read as bytes (no more UTF-8 corruption); adds working-dir pack/unpack, `conversation.jsonl`, and atomic save.
* **Honest resume semantics** — a bundle restores *conversation + environment*; "resuming execution" of a live agent depends on the agent's ACP `load_session` support and may be partial (replay ⊃ resume).

---

## 🌟 Overview

The **`.agent` specification** is an open, language-agnostic standard designed to solve the fragmentation of AI interaction data. While traditional conversation files (like `.chat` or raw JSON logs) only record static message strings, a `.agent` file functions as a **portable session container**.

It packages:

* **Conversation & Thought Chains** (Structured messages + reasoning blocks + per-turn usage)
* **Extracted Artifacts** (Decoupled code files, SVGs, HTML previews, charts)
* **Execution States** (Pause breakpoints, approval requirements, status flags)
* **Environment Snapshots** (Workspace scope, MCP server definitions, permission decisions)

**What a bundle guarantees vs. what it does not.** A `.agent` reliably restores the **conversation, artifacts, and environment** for viewing, auditing, and re-opening. It does **not** guarantee that a paused agent can be *resumed mid-execution*: that depends on the agent's ACP `load_session` support and on whether the agent can rebuild its own internal context. Treat the bundle as **replay-complete** (history + environment always recoverable) and **resume-best-effort** (continuing a live run is bounded by the agent).

---

## 📁 Repository & File Structure

A session exists in two forms:

* **Working directory** (live, while a session is open) — a plain directory the app reads/writes during the session. The conversation is an **append-only** `conversation.jsonl`; artifacts are written as files.
* **Packed bundle** (`.agent`, a standard `ZIP` archive; `.zip` also accepted) — a **checkpoint/export** materialized atomically from the working directory at save / pause / close.

Unzipping (or inspecting the working directory of) a bundle reveals the following normalized layout:

```text
my-task.agent (ZIP archive)          my-task.agent.d/ (working directory)
├── manifest.json        [Required]  Metadata, status, usage rollup, runtime hints
├── conversation.json    [Required]  Packed conversation (array form)
│   └── (live form: conversation.jsonl — one message per line, append-only)
├── environment/         [Optional]  Scope, tooling, and security
│   ├── workspace.json       Workspace root, exclude globs, associated document
│   ├── mcp_servers.json     Snapshot of MCP (Model Context Protocol) servers
│   └── permissions.json     Path allow-lists + user approval decision log
└── artifacts/           [Optional]  Decoupled generated workspace files
    ├── code/                Source code files (.py, .js, .sql, …) — text
    ├── media/               Vectors, SVGs, Plotly charts, images — may be binary
    └── raw/                 Binary or unstructured outputs — binary

```

* **Hot path**: during a session, append messages to `conversation.jsonl` and write artifacts as files — cheap, crash-safe, directly inspectable.
* **Packing**: on save / pause / close, fold `conversation.jsonl` into `conversation.json` and write the ZIP via **temp file + atomic rename**. A reader MUST accept either `conversation.json` (packed) or `conversation.jsonl` (live) and MAY accept both (jsonl wins if newer).

---

## 📄 Schemas & File Specifications

All JSON manifests MUST be UTF-8 encoded, using `snake_case` keys.

### 1. `manifest.json` (Required)

Defines bundle metadata, the session state machine, and a session-level `usage` rollup.

```json
{
  "spec_version": "1.1",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "created_at": 1700000000,
  "updated_at": 1700000500,
  "title": "Data Pipeline & Time Series Model",
  "status": "PAUSED_WAITING_FOR_USER_APPROVAL",
  "runtime_hint": {
    "recommended_provider": "anthropic",
    "recommended_agent": "claude-agent-acp",
    "recommended_model": "claude-sonnet-5-5"
  },
  "usage": {
    "input_tokens": 18422,
    "output_tokens": 5120,
    "total_cost_usd": 0.142,
    "context_window": { "used": 23542, "size": 200000 }
  }
}

```

#### Valid `status` Enum Values:

* `ACTIVE`: A prompt is in progress (streaming).
* `COMPLETED`: Session execution is fully finished.
* `PAUSED_WAITING_FOR_INPUT`: Interrupted, awaiting user input.
* `PAUSED_WAITING_FOR_USER_APPROVAL`: Security breakpoint hit; awaiting user approval (e.g., database writes, terminal commands).
* `FAILED`: Execution terminated with an unhandled exception.

`usage` is a cumulative session rollup; `context_window.used/size` reflects the latest known window occupancy. All fields optional (an agent may not report them).

---

### 2. `conversation.json` / `conversation.jsonl` (Required)

Maintains the normalized conversation, separating core prose from generated code artifacts. The **live** form is `conversation.jsonl` (one message object per line, append-only); the **packed** form is `conversation.json` (`{ "messages": [ … ] }`). The message object is identical in both.

```json
{
  "messages": [
    {
      "id": "msg_001",
      "role": "user",
      "timestamp": 1700000000,
      "content": { "text": "Extract data from data.csv and draw a trend chart." }
    },
    {
      "id": "msg_002",
      "role": "assistant",
      "timestamp": 1700000005,
      "content": {
        "thinking": "The user needs to parse local data. I will call read_file first, then generate a matplotlib script.",
        "text": "I have processed the data and generated the plot script."
      },
      "tool_calls": [
        {
          "id": "call_991",
          "name": "read_file",
          "args": { "path": "./data.csv" },
          "result": "success (100 rows)"
        }
      ],
      "artifacts_refs": ["code/plot_data.py", "media/chart.svg"],
      "usage": { "input_tokens": 1240, "output_tokens": 480, "context_window": { "used": 23542, "size": 200000 } }
    }
  ]
}

```

* `role`: `user` | `assistant` | `tool` | `system`.
* `content.thinking` (optional): reasoning block, rendered distinctly, excluded from "insert to document".
* `tool_calls[]`: `id`, `name`, `args`, `result` (and optional `status` for pending/approval states).
* `artifacts_refs[]`: paths (relative to `artifacts/`) this message produced.
* `usage` (optional, per message): the turn's tokens and the window occupancy *after* the turn — feeds the usage meter and survives reload.

**Importing `.chat` (read-only).** A Jupyter AI `.chat` maps in: `messages[].body` → `content.text`; `tool_calls` (with `title`/`raw_input`/`raw_output`) → `tool_calls`; sender-is-persona → `role: assistant`, sender-is-uuid → `role: user`. Fields with no `.agent` equivalent are preserved under `content` or dropped; the importer is tolerant.

---

### 3. `artifacts/` Directory (Optional)

All non-prose outputs (scripts, HTML pages, vector graphics, spreadsheets, images) produced by the agent MUST be decoupled into individual files here and referenced by `artifacts_refs`.

* **Benefit**: Prevents bloated JSON, eliminates UI freezing, and lets developers inspect/edit code directly in standard IDEs.
* **Text vs. binary**: `code/` is text; `media/` and `raw/` MAY be binary (PNG, XLSX, …). Parsers MUST read `media/`/`raw/` as **bytes**, never as UTF-8 text.

---

### 4. `environment/workspace.json` (Optional)

The workspace scope the agent is allowed to see and the document the session is associated with.

```json
{
  "root": "./",
  "exclude": ["private/**", "**/.env", "**/*.key"],
  "associated_document": null
}

```

* `root`: workspace root, relative to the bundle location (default `"./"`).
* `exclude`: glob patterns excluded from workspace listing/reads (default `[]`).
* `associated_document`: relative path of the currently associated document, or `null`.

---

### 5. `environment/mcp_servers.json` (Optional)

Captures [Model Context Protocol (MCP)](https://modelcontextprotocol.io) configurations the session used.

```json
{
  "mcp_servers": [
    {
      "name": "sqlite-database",
      "transport": "stdio",
      "command": "uvx",
      "args": ["mcp-server-sqlite", "--db-path", "./test.db"]
    },
    {
      "name": "docs-search",
      "transport": "http",
      "url": "http://localhost:3001/mcp",
      "headers": []
    }
  ]
}

```

> ⚠️ **Security**: these entries are executable (`command`/`args`) or network (`url`) definitions. See "Security Considerations" — a consuming app MUST NOT auto-launch them when opening a bundle it did not create.

---

### 6. `environment/permissions.json` (Optional)

Path allow-lists and the user's approval decisions, so a re-opened session shows what the agent was permitted to touch (feeds the permission panel).

```json
{
  "allowlist": {
    "read":    ["./**"],
    "write":   ["./drafts/**"],
    "execute": []
  },
  "decisions": [
    {
      "timestamp": 1700000400,
      "tool_call_id": "call_991",
      "kind": "write",
      "target": "./drafts/plot_data.py",
      "decision": "allow_always"
    }
  ]
}

```

* `allowlist.{read,write,execute}`: glob patterns the user has standing-approved.
* `decisions[]`: an audit log; `decision` ∈ `allow_once` | `allow_always` | `reject`.
* On import from another author, the allow-list is advisory only and MUST be re-confirmed (see below).

---

## 💻 Reference Implementation (Python)

Zero external dependencies (standard library only). Handles text/binary artifacts correctly, the live `conversation.jsonl` hot path, and atomic packing.

```python
import json
import os
import zipfile
import tempfile
from pathlib import Path
from typing import Any, Dict, Optional

TEXT_PREFIXES = ("artifacts/code/",)  # everything else under artifacts/ is treated as binary


class AgentBundle:
    @staticmethod
    def load(bundle_path: str) -> Dict[str, Any]:
        """Read a packed .agent bundle. Binary artifacts are returned as bytes."""
        with zipfile.ZipFile(bundle_path, "r") as z:
            names = set(z.namelist())
            manifest = json.loads(z.read("manifest.json").decode("utf-8"))

            # Prefer the live jsonl log if present, else the packed array.
            if "conversation.jsonl" in names:
                lines = z.read("conversation.jsonl").decode("utf-8").splitlines()
                conversation = {"messages": [json.loads(l) for l in lines if l.strip()]}
            else:
                conversation = json.loads(z.read("conversation.json").decode("utf-8"))

            artifacts: Dict[str, Any] = {}
            for name in names:
                if name.startswith("artifacts/") and not name.endswith("/"):
                    key = name[len("artifacts/"):]
                    raw = z.read(name)
                    artifacts[key] = (
                        raw.decode("utf-8") if name.startswith(TEXT_PREFIXES) else raw
                    )

            environment = {
                key: json.loads(z.read(f"environment/{key}").decode("utf-8"))
                for key in ("workspace.json", "mcp_servers.json", "permissions.json")
                if f"environment/{key}" in names
            }
            return {"manifest": manifest, "conversation": conversation,
                    "artifacts": artifacts, "environment": environment}

    @staticmethod
    def save(output_path: str, manifest: dict, conversation: dict,
             artifacts: Optional[dict] = None, environment: Optional[dict] = None):
        """Pack a session into a .agent file atomically (temp file + rename).

        `artifacts` maps 'code/foo.py' -> str (text) or 'media/x.png' -> bytes.
        """
        out = Path(output_path)
        fd, tmp = tempfile.mkstemp(suffix=".agent", dir=str(out.parent))
        os.close(fd)
        try:
            with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False))
                z.writestr("conversation.json", json.dumps(conversation, indent=2, ensure_ascii=False))
                for key, data in (environment or {}).items():
                    z.writestr(f"environment/{key}", json.dumps(data, indent=2, ensure_ascii=False))
                for rel_path, content in (artifacts or {}).items():
                    z.writestr(f"artifacts/{rel_path}",
                               content if isinstance(content, (bytes, bytearray)) else str(content))
            os.replace(tmp, output_path)   # atomic on the same filesystem
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)

    @staticmethod
    def append_message(working_dir: str, message: dict):
        """Hot path: append one message to the live conversation.jsonl."""
        p = Path(working_dir) / "conversation.jsonl"
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps(message, ensure_ascii=False) + "\n")

```

---

## 🔄 Backward Compatibility & Degradation

1. **Fallback to flat chat**: A client that cannot parse ZIP can extract `conversation.json` (or fold `conversation.jsonl`) and render it as a flat chat log.
2. **`.chat` interop is import-only**: `.agent` tooling MAY import a Jupyter AI `.chat` (read-only). It does **not** write `.chat`; a one-shot export to `.chat` is optional and out of the live path.
3. **Graceful parser tolerance**: Parsers MUST ignore missing optional folders or unrecognized metadata fields without throwing. `spec_version` is informational; a `1.x` reader SHOULD read any `1.y` bundle.

---

## 🔒 Security Considerations

A `.agent` is a **portable, shareable** container that can carry executable definitions. A consuming application:

1. **MUST NOT auto-launch** `environment/mcp_servers.json` entries (`command`/`args`, or `url`) when opening a bundle it did not create. Surface them and require explicit, per-server user approval.
2. **MUST treat `environment/permissions.json` as advisory on import** — allow-lists from another author are re-confirmed before any write/execute is permitted; never silently inherit `allow_always`.
3. **MUST treat `artifacts/` as untrusted data** — code/HTML/SVG may be malicious. Do not execute or render with ambient privileges without user intent.
4. **SHOULD sanitize paths** — reject artifact or workspace paths that escape the bundle/workspace root (`../`, absolute paths, symlinks).

---

## 🧩 Profiles & Scope

* **Kuusi reference profile** — the subset Kuusi implements first: `manifest.json` + `conversation.{jsonl,json}` + `environment/workspace.json`, with `artifacts/` and the other `environment/` files optional. This is the shipping target; it does not require any field an agent cannot provide.
* **Universal standard (aspirational)** — the broader goal of a shared cross-tool format with multi-language SDKs. Pursued as a north star; it does not gate the reference profile.

---

## 🤝 Contributing & Ecosystem

We invite IDE plugin authors, CLI tool builders, and AI application developers to adopt and contribute to the `.agent` specification.

* **Issues**: Suggest schema updates or report edge cases.
* **Pull Requests**: Submit integrations, SDKs (Node.js, Go, Rust), or example parsers.

*License: MIT*
