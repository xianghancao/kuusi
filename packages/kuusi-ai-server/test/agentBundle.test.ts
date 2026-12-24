import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { strToU8, unzipSync, zipSync } from "fflate";

import {
  appendMessage,
  initWorkingDir,
  newManifest,
  pack,
  peekConversation,
  peekManifest,
  readConversation,
  readEnvironment,
  readManifest,
  setAgentId,
  setEnvironment,
  setModel,
  setSessionId,
  unpack,
  writeArtifact,
} from "../src/agentBundle.js";
import { tempDir } from "./helpers.js";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 0xff]);

const ids = (messages: Array<Record<string, unknown>>): unknown[] =>
  messages.map(({ id }) => id);

const chatWith = (dir: string, name: string, ...messages: string[]): string => {
  const workingDir = path.join(dir, name);
  initWorkingDir(workingDir, newManifest("Chat"));
  messages.forEach((id) =>
    appendMessage(workingDir, { id, role: "user", content: { text: id } }),
  );
  return workingDir;
};

test("everything in a chat survives a save and an open", (t) => {
  const dir = tempDir(t);
  const from = chatWith(dir, "from", "m1", "héllo 树 \u2028 \u0085");
  writeArtifact(from, "code/p.py", "print('héllo')");
  writeArtifact(from, "media/c.png", PNG);
  setEnvironment(from, { "workspace.json": { root: "./" } });
  setSessionId(from, "sess-REAL");
  setAgentId(from, "cursor");
  setModel(from, "gpt-5-high");
  const file = path.join(dir, "chat.agent");
  pack(from, file);

  const to = path.join(dir, "to");
  unpack(file, to);

  assert.deepEqual(readConversation(to), readConversation(from));
  assert.equal(fs.readFileSync(path.join(to, "artifacts/code/p.py"), "utf8"), "print('héllo')");
  assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(to, "artifacts/media/c.png"))), PNG);
  assert.deepEqual(readEnvironment(to, "workspace.json"), { root: "./" });
  for (const manifest of [readManifest(to), peekManifest(file)]) {
    assert.equal(manifest.title, "Chat");
    assert.equal(manifest.agent_session_id, "sess-REAL");
    assert.equal(manifest.agent_id, "cursor");
    assert.equal(manifest.model, "gpt-5-high");
  }
});

test("an opened chat goes on where it was", (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, "a.agent");
  pack(chatWith(dir, "one", "m1"), file);
  const two = path.join(dir, "two");
  unpack(file, two);
  appendMessage(two, { id: "m2" });
  pack(two, file);

  assert.deepEqual(ids(peekConversation(file)), ["m1", "m2"]);
});

test("saving leaves nothing but the file, and a failed one leaves the old", (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, "sub", "x.agent");
  const workingDir = chatWith(dir, "wd", "m1");
  pack(workingDir, file);
  const before = fs.readFileSync(file);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["x.agent"]);

  fs.appendFileSync(path.join(workingDir, "conversation.jsonl"), "broken\n{}\n");
  assert.throws(() => pack(workingDir, file));
  assert.deepEqual(fs.readFileSync(file), before);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["x.agent"]);
});

test("the live conversation wins over the packed one", (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, "x.agent");
  pack(chatWith(dir, "wd", "packed"), file);
  fs.writeFileSync(
    file,
    zipSync({
      ...unzipSync(fs.readFileSync(file)),
      "conversation.jsonl": strToU8('{"id": "live"}\n'),
    }),
  );
  assert.deepEqual(ids(peekConversation(file)), ["live"]);
});

test("a last line cut off by a crash costs only itself", (t) => {
  const workingDir = chatWith(tempDir(t), "wd", "m1", "m2");
  fs.appendFileSync(path.join(workingDir, "conversation.jsonl"), '{"id": "m3", "con');
  assert.deepEqual(ids(readConversation(workingDir).messages), ["m1", "m2"]);
});

for (const name of [
  "artifacts/../../escape.txt",
  "artifacts/..\\..\\escape.txt",
  "artifacts/../manifest.json",
]) {
  test(`a bundle that writes to ${name} is refused as a whole`, (t) => {
    const dir = tempDir(t);
    const file = path.join(dir, "evil.agent");
    fs.writeFileSync(
      file,
      zipSync({
        "manifest.json": strToU8("{}"),
        "conversation.json": strToU8('{"messages": []}'),
        [name]: strToU8("pwned"),
      }),
    );
    assert.throws(() => unpack(file, path.join(dir, "wd")), /unsafe path/);
    assert.deepEqual(fs.readdirSync(dir), ["evil.agent"]);
  });
}

test("a bundle without a manifest has an empty one", (t) => {
  const file = path.join(tempDir(t), "empty.agent");
  fs.writeFileSync(file, zipSync({ "conversation.json": strToU8("{}") }));
  assert.deepEqual(peekManifest(file), {});
  assert.deepEqual(peekConversation(file), []);
});
