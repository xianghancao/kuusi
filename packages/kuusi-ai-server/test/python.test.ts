/** The Python server and this one share the `.agent` files. */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  appendMessage,
  initWorkingDir,
  newManifest,
  pack,
  readConversation,
  readEnvironment,
  readManifest,
  setAgentId,
  setEnvironment,
  setSessionId,
  unpack,
  writeArtifact,
} from "../src/agentBundle.js";
import { AGENTS } from "../src/agents.js";
import { tempDir } from "./helpers.js";

const pythonDir = fileURLToPath(
  new URL("../../jupyterlab-kuusi/jupyterlab_kuusi/ai/", import.meta.url),
);
const python = process.env.KUUSI_PYTHON ?? (process.platform === "win32" ? "python" : "python3");
const skip = spawnSync(python, ["-c", "import json, zipfile"]).status !== 0 && "no Python here";

const run = (script: string, ...args: string[]): string =>
  execFileSync(python, ["-X", "utf8", "-c", script, ...args], {
    encoding: "utf8",
    env: { ...process.env, PYTHONPATH: pythonDir, PYTHONDONTWRITEBYTECODE: "1" },
  });

test("a chat goes to Python and back unchanged", { skip }, (t) => {
  const dir = tempDir(t);
  const [from, middle, to] = ["from", "middle", "to"].map((name) => path.join(dir, name));
  const [ours, theirs] = [path.join(dir, "ours.agent"), path.join(dir, "theirs.agent")];
  initWorkingDir(from!, newManifest("树 chat"));
  appendMessage(from!, { id: "m1", role: "user", content: { text: "Zażółć 树 🌲" } });
  setSessionId(from!, "sess");
  setAgentId(from!, "codex");
  setEnvironment(from!, { "queue.json": { items: [{ text: "später" }], hold: true } });
  writeArtifact(from!, "图/a.bin", new Uint8Array([0, 255, 13, 10]));
  pack(from!, ours);

  run(
    `import sys, agent_bundle as ab
ours, middle, theirs = sys.argv[1:]
assert ab.peek_manifest(ours)["agent_id"] == "codex"
ab.unpack(ours, middle)
assert ab.read_environment(middle, "queue.json")["hold"] is True
ab.append_message(middle, {"id": "m2", "role": "assistant", "content": {"text": "vom Python 树"}})
ab.pack(middle, theirs)`,
    ours,
    middle!,
    theirs,
  );

  unpack(theirs, to!);
  assert.deepEqual(readConversation(to!).messages, [
    ...readConversation(from!).messages,
    { id: "m2", role: "assistant", content: { text: "vom Python 树" } },
  ]);
  assert.equal(readManifest(to!).title, "树 chat");
  assert.equal(readManifest(to!).agent_session_id, "sess");
  assert.deepEqual(readEnvironment(to!, "queue.json"), { items: [{ text: "später" }], hold: true });
  assert.deepEqual([...fs.readFileSync(path.join(to!, "artifacts/图/a.bin"))], [0, 255, 13, 10]);
});

test("both know the same agents", { skip }, () => {
  const listed = run(
    `import ast, json, sys
tree = ast.parse(open(sys.argv[1], encoding="utf-8").read())
print(json.dumps(next(ast.literal_eval(n.value) for n in tree.body
    if isinstance(n, ast.Assign) and n.targets[0].id == "AI_AGENTS")))`,
    path.join(pythonDir, "handlers.py"),
  );
  assert.deepEqual(JSON.parse(listed), AGENTS);
});
