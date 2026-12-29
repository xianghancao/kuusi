import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import {
  appendMessage,
  initWorkingDir,
  pack,
  peekConversation,
  peekManifest,
  readManifest,
  setSessionId,
  type JsonObject,
} from "../src/agentBundle.js";
import { installFakeAgent, openChat, tempDir } from "./helpers.js";
import { pretendAgent } from "./pretendAgent.js";

const texts = (messages: JsonObject[]): unknown[] =>
  messages.map(({ role, content }) => [role, (content as JsonObject).text]);

/** A saved chat of two messages. */
const savedChat = (dir: string, sessionId?: string): string => {
  const workingDir = path.join(dir, "before");
  const file = path.join(dir, "chat.agent");
  initWorkingDir(workingDir);
  appendMessage(workingDir, { id: "m1", role: "user", content: { text: "hello" } });
  appendMessage(workingDir, { id: "m2", role: "assistant", content: { text: "hi there" } });
  if (sessionId) {
    setSessionId(workingDir, sessionId);
  }
  pack(workingDir, file);
  return file;
};

// --- with a real program ---------------------------------------------------------

test("a prompt is answered, and both are saved", async (t) => {
  const agent = installFakeAgent(t);
  const cwd = tempDir(t);
  const file = path.join(cwd, "chat.agent");
  const { chat, sent, until, workingDir } = openChat(t, { cwd, agentPath: file, title: "T" });
  fs.writeFileSync(path.join(cwd, "notes.md"), "# Notes");

  await chat.handle({ action: "prompt", text: "hi 树", refs: ["notes.md", "../x"] });
  await until("done");

  assert.deepEqual(
    sent.map(({ type }) => type),
    [
      "session",
      "modes",
      "config",
      "agent_status",
      "thought",
      "text",
      "text",
      "text",
      "usage",
      "done",
    ],
  );
  assert.deepEqual(agent.log()[0], ["new", cwd]);

  await chat.handle({ action: "save", silent: true });
  assert.deepEqual(sent.at(-1), { type: "saved", path: file, silent: true });
  await chat.close();

  const messages = peekConversation(file);
  assert.deepEqual(texts(messages), [
    ["user", "hi 树"],
    ["assistant", "You said: hi 树 (notes.md)"],
  ]);
  assert.deepEqual((messages[0]!.content as JsonObject).refs, ["notes.md"]);
  assert.equal((messages[1]!.content as JsonObject).thinking, "Easy.");
  assert.equal((messages[1]!.usage as JsonObject).used, 7);
  const manifest = peekManifest(file);
  assert.equal(manifest.title, "T");
  assert.equal(manifest.agent_id, "claude");
  assert.match(String(manifest.agent_session_id), /^fake-\d+$/);
  assert.equal(fs.existsSync(workingDir), false, "nothing is left in the temporary folder");
});

test("the agent waits for an answer, and hears it", async (t) => {
  installFakeAgent(t);
  const { chat, sent, until } = openChat(t, { cwd: tempDir(t) });
  for (const [answer, said] of [
    ["yes", "Chosen: yes"],
    ["no", "Chosen: no"],
    [null, "Refused"],
  ]) {
    const from = sent.length;
    await chat.handle({ action: "prompt", text: "ask" });
    const question = await until("permission_request", from);
    assert.equal(question.title, "Delete everything");
    await chat.handle({ action: "permission", tool_call_id: "t1", option_id: answer });
    await until("done", from);
    assert.equal(sent.slice(from).find(({ type }) => type === "text")?.text, said);
  }
});

test("model and mode reach the agent, and the model is remembered", async (t) => {
  const agent = installFakeAgent(t);
  const { chat, workingDir } = openChat(t, { cwd: tempDir(t) });
  await chat.handle({ action: "start_agent" });
  await chat.handle({ action: "config", config_id: "model", value: "large" });
  await chat.handle({ action: "mode", mode_id: "auto" });
  assert.deepEqual(agent.log().slice(1), [
    ["config", ["model", "large"]],
    ["mode", "auto"],
  ]);
  assert.equal(readManifest(workingDir).model, "large");
});

test("Stop ends the turn and keeps what was said", async (t) => {
  const agent = installFakeAgent(t);
  const cwd = tempDir(t);
  const file = path.join(cwd, "c.agent");
  const { chat, until } = openChat(t, { cwd, agentPath: file });
  await chat.handle({ action: "prompt", text: "slow" });
  await until("text");
  await chat.handle({ action: "cancel" });
  assert.equal((await until("done")).stop_reason, "cancelled");
  assert.deepEqual(agent.log().at(-1), ["cancel", null]);
  await chat.close();
  assert.deepEqual(texts(peekConversation(file)), [
    ["user", "slow"],
    ["assistant", "Counting"],
  ]);
});

test("an agent that crashes says why, and the chat goes on", async (t) => {
  installFakeAgent(t);
  const cwd = tempDir(t);
  const file = path.join(cwd, "c.agent");
  const { chat, sent, until } = openChat(t, { cwd, agentPath: file });
  await chat.handle({ action: "prompt", text: "crash" });
  assert.match(String((await until("error")).message), /stopped: segmentation fault/);

  const from = sent.length;
  await chat.handle({ action: "prompt", text: "again" });
  await until("done", from);
  await chat.close();
  assert.deepEqual(texts(peekConversation(file)), [
    ["user", "crash"],
    ["assistant", "Half a "],
    ["user", "again"],
    ["assistant", "You said: again"],
  ]);
});

test("a silent agent is given up on, and the next prompt gets a new one", async (t) => {
  installFakeAgent(t);
  const { chat, sent, until } = openChat(t, { cwd: tempDir(t), silenceLimitMs: 1500 });
  await chat.handle({ action: "prompt", text: "hang" });
  assert.match(String((await until("error")).message), /unresponsive/);
  const from = sent.length;
  await chat.handle({ action: "prompt", text: "again" });
  await until("done", from);
});

test("a question may stay open longer than an agent may be silent", async (t) => {
  installFakeAgent(t);
  const { chat, sent, until } = openChat(t, { cwd: tempDir(t), silenceLimitMs: 1500 });
  await chat.handle({ action: "prompt", text: "ask" });
  await until("permission_request");
  await new Promise((resolve) => setTimeout(resolve, 2200));
  assert.equal(sent.some(({ type }) => type === "error"), false);
  await chat.handle({ action: "permission", tool_call_id: "t1", option_id: "yes" });
  await until("done");
});

test("an agent that will not start says why", async (t) => {
  installFakeAgent(t, { env: { KUUSI_FAKE_START: "fail" } });
  const { chat, until } = openChat(t, { cwd: tempDir(t) });
  await chat.handle({ action: "prompt", text: "hi" });
  const status = await until("agent_status");
  assert.equal(status.available, false);
  assert.equal(status.stopped, true);
  assert.match(String(status.message), /Please sign in first/);
  await until("error");
});

test("an agent that hangs at the start is given up on, or can be stopped", async (t) => {
  installFakeAgent(t, { env: { KUUSI_FAKE_START: "hang" } });
  const first = openChat(t, { cwd: tempDir(t), silenceLimitMs: 300 });
  await first.chat.handle({ action: "prompt", text: "hi" });
  await first.until("error");

  const second = openChat(t, { cwd: tempDir(t) });
  void second.chat.handle({ action: "start_agent" });
  await new Promise((resolve) => setTimeout(resolve, 200));
  await second.chat.handle({ action: "stop_agent" });
  assert.equal(second.sent.at(-1)?.stopped, true);

  const third = openChat(t, { cwd: tempDir(t) });
  await third.chat.handle({ action: "prompt", text: "hi" });
  await third.chat.handle({ action: "cancel" });
  assert.equal((await third.until("done")).stop_reason, "cancelled");
  await third.chat.close();
});

test("an agent that is not installed is named", async (t) => {
  const home = tempDir(t);
  installFakeAgent(t, { env: { PATH: home, HOME: home, USERPROFILE: home, APPDATA: home } });
  const { chat, until } = openChat(t, { cwd: tempDir(t), agentId: "cursor" });
  await chat.handle({ action: "prompt", text: "hi" });
  const status = await until("agent_status");
  assert.equal(status.available, false);
  assert.equal(status.binary, "cursor-agent");
  assert.match(String((await until("error")).message), /cursor-agent was not found/);
});

test("a saved chat goes on with the agent's own memory", async (t) => {
  const agent = installFakeAgent(t);
  const cwd = tempDir(t);
  const file = savedChat(cwd, "sess-OLD");
  const { chat, sent, until } = openChat(t, { cwd, agentPath: file });
  await chat.handle({ action: "prompt", text: "continue" });
  await until("done");

  assert.deepEqual(agent.log().map(([what]) => what), ["load", "prompt"]);
  assert.equal(sent.filter(({ type }) => type === "history").length, 1);
  assert.equal(sent.some(({ text }) => text === "REPLAYED"), false);
  await chat.close();
  assert.equal(peekConversation(file).length, 4);
});

test("a session the agent has forgotten is replaced by a new one", async (t) => {
  const agent = installFakeAgent(t);
  const cwd = tempDir(t);
  const { chat, until } = openChat(t, { cwd, agentPath: savedChat(cwd, "forgotten") });
  await chat.handle({ action: "prompt", text: "continue" });
  await until("resume_failed");
  await until("done");
  assert.deepEqual(agent.log().map(([what]) => what), ["load", "new", "prompt"]);
});

// --- with an agent inside the test -------------------------------------------------

test("opening a chat shows it and starts no agent", async (t) => {
  const { connect, calls } = pretendAgent();
  const cwd = tempDir(t);
  const { chat, sent } = openChat(t, { cwd, agentPath: savedChat(cwd), connect });
  await chat.start();
  assert.deepEqual(
    (sent[0]!.messages as JsonObject[]).map(({ id }) => id),
    ["m1", "m2"],
  );
  assert.deepEqual(calls, []);
});

test("closing right after a prompt loses nothing", async (t) => {
  const { connect } = pretendAgent({
    prompt: async ({ sessionUpdate }) => {
      sessionUpdate("sess-1", {
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text: "Half" },
      });
      await new Promise(() => undefined);
    },
  });
  const cwd = tempDir(t);
  const file = path.join(cwd, "c.agent");
  const { chat, until } = openChat(t, { cwd, agentPath: file, connect });
  await chat.handle({ action: "prompt", text: "hi" });
  await until("text");
  await chat.close();
  assert.deepEqual(texts(peekConversation(file)), [
    ["user", "hi"],
    ["assistant", "Half"],
  ]);
});

test("a chat with fewer messages does not replace a fuller one", async (t) => {
  const { connect } = pretendAgent();
  const cwd = tempDir(t);
  const file = savedChat(cwd);
  const one = openChat(t, { cwd, agentPath: file, connect });
  const two = openChat(t, { cwd, agentPath: file, connect });
  await one.chat.start();
  await two.chat.start();
  await one.chat.handle({ action: "prompt", text: "more" });
  await one.until("done");
  await one.chat.close();
  await two.chat.close();
  assert.equal(peekConversation(file).length, 4);
});

test("a stopped agent can be started again", async (t) => {
  const { connect, calls } = pretendAgent();
  const { chat, sent } = openChat(t, { cwd: tempDir(t), connect });
  for (const action of ["start_agent", "stop_agent", "start_agent"]) {
    await chat.handle({ action });
  }
  assert.deepEqual(
    sent.filter(({ type }) => type === "agent_status").map(({ available }) => available),
    [true, false, true],
  );
  assert.equal(calls.filter(([what]) => what === "connect").length, 2);
});

test("an agent that ended by itself is started again", async (t) => {
  const { connect, calls, die } = pretendAgent();
  const { chat, until } = openChat(t, { cwd: tempDir(t), connect });
  await chat.handle({ action: "start_agent" });
  die();
  await chat.handle({ action: "prompt", text: "hi" });
  await until("done");
  assert.deepEqual(
    calls.map(([what]) => what),
    ["connect", "new", "close", "connect", "load", "prompt"],
  );
});

test("asked twice at once, one agent starts", async (t) => {
  const { connect, calls } = pretendAgent();
  const { chat, until } = openChat(t, { cwd: tempDir(t), connect });
  void chat.handle({ action: "start_agent" });
  void chat.handle({ action: "prompt", text: "hi" });
  await until("done");
  assert.equal(calls.filter(([what]) => what === "connect").length, 1);
});

test("waiting messages are kept with the chat", async (t) => {
  const { connect } = pretendAgent();
  const cwd = tempDir(t);
  const file = savedChat(cwd);
  const one = openChat(t, { cwd, agentPath: file, connect });
  await one.chat.handle({ action: "save", queue: [{ text: "later" }], queue_hold: true });
  await one.chat.close();
  const two = openChat(t, { cwd, agentPath: file, connect });
  await two.chat.start();
  assert.deepEqual(two.sent.at(-1), { type: "queue", items: [{ text: "later" }], hold: true });
});

test("after a rename, the old file stays away", async (t) => {
  const { connect } = pretendAgent();
  const cwd = tempDir(t);
  const [before, after] = [path.join(cwd, "old.agent"), path.join(cwd, "new.agent")];
  const { chat, until } = openChat(t, { cwd, agentPath: before, connect });
  await chat.handle({ action: "prompt", text: "hi" });
  await until("done");
  chat.setAgentPath(after);
  await chat.close();
  assert.equal(fs.existsSync(before), false);
  assert.equal(peekConversation(after).length, 2);
});

test("without a file to save to, the messages are not deleted", async (t) => {
  const { connect } = pretendAgent();
  const { chat, until, workingDir } = openChat(t, { cwd: tempDir(t), connect });
  await chat.handle({ action: "prompt", text: "hi" });
  await until("done");
  await chat.close();
  assert.equal(fs.existsSync(workingDir), true);
});

test("a file that is not a chat is reported, not overwritten", async (t) => {
  const { connect } = pretendAgent();
  const cwd = tempDir(t);
  const file = path.join(cwd, "c.agent");
  fs.writeFileSync(file, "this is no ZIP");
  const { chat, sent } = openChat(t, { cwd, agentPath: file, connect });
  await chat.handle({ action: "prompt", text: "hi" });
  assert.equal(sent[0]?.type, "error");
  await chat.handle({ action: "save" });
  await chat.close();
  assert.equal(fs.readFileSync(file, "utf8"), "this is no ZIP");
});

test("lists the files of the workspace", async (t) => {
  const { connect } = pretendAgent();
  const cwd = tempDir(t);
  fs.writeFileSync(path.join(cwd, "a.md"), "A");
  const { chat, sent } = openChat(t, { cwd, connect });
  await chat.handle({ action: "list_workspace" });
  assert.deepEqual(sent, [{ type: "workspace_files", files: ["a.md"] }]);
});

test("closing waits for an agent that is still being stopped", async (t) => {
  const { connect } = pretendAgent({ prompt: () => new Promise(() => undefined) });
  let running = 0;
  const { chat, until } = openChat(t, {
    cwd: tempDir(t),
    silenceLimitMs: 100,
    connect: async (...args) => {
      const agent = await connect(...args);
      running += 1;
      const close = async (): Promise<void> => {
        await new Promise((resolve) => setTimeout(resolve, 400));
        running -= 1;
        await agent.close();
      };
      return { ...agent, close };
    },
  });
  await chat.handle({ action: "prompt", text: "hi" });
  await until("error");
  assert.equal(running, 1);
  await chat.close();
  assert.equal(running, 0);
});
