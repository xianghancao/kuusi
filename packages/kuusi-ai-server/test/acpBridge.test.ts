import assert from "node:assert/strict";
import { test } from "node:test";

import type { SessionUpdate } from "@agentclientprotocol/sdk";

import { AcpBridge, updateToEvent, type ChatEvent } from "../src/acpBridge.js";
import { pretendAgent } from "./pretendAgent.js";

const eventOf = (update: unknown): ChatEvent | null =>
  updateToEvent("s", update as SessionUpdate);

test("updates become the events the page knows", () => {
  const content = { type: "text", text: "hi" };
  assert.deepEqual(eventOf({ sessionUpdate: "agent_message_chunk", content }), {
    type: "text",
    session_id: "s",
    text: "hi",
  });
  assert.equal(eventOf({ sessionUpdate: "agent_thought_chunk", content })?.type, "thought");
  assert.equal(
    eventOf({
      sessionUpdate: "agent_message_chunk",
      content: { type: "image", data: "", mimeType: "image/png" },
    })?.text,
    "<image>",
  );
  assert.deepEqual(
    eventOf({
      sessionUpdate: "tool_call_update",
      toolCallId: "t1",
      status: "completed",
      _meta: {},
    }),
    {
      type: "tool_call",
      session_id: "s",
      phase: "progress",
      tool_call_id: "t1",
      title: null,
      kind: null,
      status: "completed",
    },
  );
  assert.deepEqual(
    eventOf({
      sessionUpdate: "usage_update",
      used: 1,
      size: 2,
      cost: { amount: 0.5, currency: "USD" },
    })?.cost,
    { amount: 0.5, currency: "USD" },
  );
  assert.deepEqual(
    eventOf({
      sessionUpdate: "available_commands_update",
      availableCommands: [
        { name: "init", description: "Start" },
        { name: "", description: "nameless" },
      ],
    })?.commands,
    [{ name: "init", description: "Start" }],
  );
  assert.equal(eventOf({ sessionUpdate: "plan", entries: [] }), null);
});

const optionsWithMode = [
  {
    id: "mode",
    name: "Mode",
    type: "select" as const,
    currentValue: "default",
    options: [{ value: "default", name: "Default" }],
  },
  {
    id: "model",
    name: "Model",
    type: "select" as const,
    currentValue: "small",
    options: [{ value: "small", name: "Small", description: null }],
  },
];

const configIds = (events: ChatEvent[]): unknown[] =>
  events
    .filter(({ type }) => type === "config")
    .flatMap(({ config_options: options }) =>
      (options as Array<{ id: string }>).map(({ id }) => id),
    );

test("an option named mode is left out only when there are real modes", async () => {
  const modes = {
    currentModeId: "default",
    availableModes: [{ id: "auto", name: "Auto", description: "x" }],
  };
  for (const [opened, ids] of [
    [{ modes, configOptions: optionsWithMode }, ["model"]],
    [{ configOptions: optionsWithMode }, ["mode", "model"]],
  ] as const) {
    const events: ChatEvent[] = [];
    const { connect } = pretendAgent({ opened });
    const bridge = new AcpBridge((event) => events.push(event), {
      command: ["x"],
      cwd: "/",
      connect,
    });
    await bridge.start();
    assert.deepEqual(configIds(events), ids);
    if ("modes" in opened) {
      assert.deepEqual(events.find(({ type }) => type === "modes"), {
        type: "modes",
        session_id: "sess-1",
        current_mode_id: "default",
        available_modes: [{ id: "auto", name: "Auto" }],
      });
    } else {
      const config = events.find(({ type }) => type === "config");
      assert.deepEqual((config?.config_options as unknown[])[1], {
        id: "model",
        name: "Model",
        type: "select",
        current_value: "small",
        options: [{ value: "small", name: "Small" }],
      });
    }
  }
});

test("files go along as links", async () => {
  const { connect, calls } = pretendAgent();
  const bridge = new AcpBridge(() => undefined, { command: ["x"], cwd: "/", connect });
  await bridge.start();
  await bridge.prompt("Read it", [
    { path: "a.md", uri: "file:///a.md", name: "a.md", mimeType: "text/markdown" },
  ]);
  assert.deepEqual(calls.at(-1), [
    "prompt",
    [
      { type: "text", text: "Read it" },
      { type: "resource_link", uri: "file:///a.md", name: "a.md", mimeType: "text/markdown" },
    ],
  ]);
});

test("an answer that was not offered counts as a refusal", async () => {
  for (const [answer, outcome] of [
    ["yes", { outcome: "selected", optionId: "yes" }],
    ["something else", { outcome: "cancelled" }],
    [null, { outcome: "cancelled" }],
  ] as const) {
    const { connect, callbacks } = pretendAgent();
    const bridge = new AcpBridge(() => undefined, {
      command: ["x"],
      cwd: "/",
      connect,
      resolvePermission: async () => answer,
    });
    await bridge.start();
    const response = await callbacks().requestPermission({
      sessionId: "sess-1",
      toolCall: { toolCallId: "t1", title: "ls" },
      options: [{ optionId: "yes", name: "Allow", kind: "allow_once" }],
    });
    assert.deepEqual(response, { outcome });
  }
});

test("no prompt before the start", async () => {
  const bridge = new AcpBridge(() => undefined, { command: ["x"], cwd: "/" });
  await assert.rejects(bridge.prompt("hi"), /not been started/);
});
