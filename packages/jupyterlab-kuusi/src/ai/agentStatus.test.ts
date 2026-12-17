import assert from "node:assert/strict";
import test from "node:test";

import { resolveAgentState } from "./agentStatus";

test("no server answer is unknown, never a claim either way", () => {
  assert.equal(resolveAgentState(undefined, true), "unknown");
});

test("a missing executable is missing even if it connected once", () => {
  assert.equal(
    resolveAgentState({ binary: "codex-acp", installed: false }, true),
    "missing",
  );
});

test("installed and connected before is ready; otherwise only installed", () => {
  const info = { binary: "gemini", installed: true };
  assert.equal(resolveAgentState(info, true), "ready");
  assert.equal(resolveAgentState(info, false), "installed");
});
