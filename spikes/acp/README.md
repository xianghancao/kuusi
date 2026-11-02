# Step 0 — ACP spike (throwaway PoC)

Goal (per `docs/kuusi-ai-spec.md` → 实现路线图 → 第 0 步): prove the hardest link of
the self-managed-ACP architecture before building anything else —

> a plain process spawns `claude-agent-acp`, drives it with the official `acp`
> library, opens one session, sends one prompt, and streams the reply back.
> No Jupyter, no MCP, no UI, no `.agent` storage.

## Prerequisites

- `pip install agent-client-protocol` (import name `acp`) — already present in the
  env Jupyter AI uses.
- `npm i -g @zed-industries/claude-agent-acp` (provides `claude-agent-acp`).
- `claude /login` — uses the user's **Claude subscription, no API key**.

## Run

```bash
cd "$(mktemp -d)"            # run in an empty cwd so the agent doesn't scan a big tree
python3 /path/to/spikes/acp/acp_spike.py "Reply with exactly: hello from acp"
```

## Verified result (2026-10-23)

```
[spawned claude-agent-acp pid=…]
[initialized; agent protocol_version=1]
[session …]
[prompt] Reply with exactly: hello from acp
[reply] hello from acp
[done; stop_reason=end_turn]
```

✅ Gate passed: `spawn → initialize → new_session → prompt → streamed session/update →
end_turn`, no API key. The walking skeleton (第一步) grows from here.

## What this maps to in the real build

| spike piece | becomes (第一步 / 第二步) |
|---|---|
| `spawn_agent_process` + `initialize`/`new_session`/`prompt` | the **ACP bridge** (server extension), AC-1 core — no `@jupyterlab/*` |
| `SpikeClient.session_update` printing text | stream into **`parseAIBlocks` → block renderer** (view layer) |
| `SpikeClient.request_permission` auto-allow | the **permission panel** (第二步) |
| ignored usage/mode updates | the **usage meter / mode knobs** (第二步) |
| `mcp_servers=[]` | **read-only MCP server**, reusing the user's MCP config (第二步) |

## Scope / caveats

- Throwaway: single prompt, no session persistence, auto-allows permissions, ignores
  tool-call/usage/mode updates. Do **not** grow this file into the product; it informs
  the skeleton, then gets deleted.
- `request_permission` auto-allows the first option so the run never blocks — fine for a
  spike, **never** a product default (see spec 决策/权限面板).
