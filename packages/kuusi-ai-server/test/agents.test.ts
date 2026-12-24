import assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import {
  agentCommand,
  agentEnvironment,
  agentInstallStatus,
  AGENTS,
  startAgent,
  stopAgentProcess,
} from "../src/agents.js";
import { installFakeAgent, tempDir } from "./helpers.js";

test("only known agents can be started", () => {
  assert.deepEqual(agentCommand("codex"), ["codex-acp"]);
  for (const id of ["rm", "toString", "__proto__", ""]) {
    assert.deepEqual(agentCommand(id), AGENTS.claude);
  }
});

test("tells which agents are installed", (t) => {
  installFakeAgent(t, { name: "codex-acp" });
  const status = agentInstallStatus();
  assert.deepEqual(Object.keys(status), Object.keys(AGENTS));
  assert.deepEqual(status.codex, { binary: "codex-acp", installed: true });
});

test("the host's own variables stay behind", () => {
  const env = agentEnvironment({
    PATH: path.join("some", "where"),
    ELECTRON_RUN_AS_NODE: "1",
    VSCODE_PID: "2",
    HOME: "x",
    CLAUDE_CODE_EXECUTABLE: "mine",
  });
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(env.VSCODE_PID, undefined);
  assert.equal(env.HOME, "x");
  assert.equal(env.CLAUDE_CODE_EXECUTABLE, "mine");
  assert.equal(env.PATH?.split(path.delimiter)[0], path.join("some", "where"));
});

test("a stopped agent is gone", async (t) => {
  installFakeAgent(t);
  const child = startAgent(["claude-agent-acp"], tempDir(t));
  await new Promise((resolve) => child.once("spawn", resolve));
  await stopAgentProcess(child, 1000);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
});

test("an agent that is not there says so", (t) => {
  assert.throws(() => startAgent(["no-such-agent-x"], tempDir(t)), /no-such-agent-x was not found/);
});
