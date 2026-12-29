/**
 * An agent for tests: a real program speaking real ACP, without a model behind
 * it. What it does is in the prompt: "ask", "hang", "crash", "slow", "table",
 * "files"; to anything else it answers "You said: …".
 *
 * KUUSI_FAKE_START=fail|hang changes how it starts; KUUSI_FAKE_LOG is a file it
 * writes what it is told into.
 */
import { appendFileSync } from "node:fs";
import { Readable, Writable } from "node:stream";

import { agent, methods, ndJsonStream, PROTOCOL_VERSION } from "@agentclientprotocol/sdk";

const start = process.env.KUUSI_FAKE_START;
if (start === "fail") {
  console.error("Please sign in first: run `fake login`");
  process.exit(3);
}

const log = (what, value) => {
  if (process.env.KUUSI_FAKE_LOG) {
    appendFileSync(process.env.KUUSI_FAKE_LOG, `${JSON.stringify([what, value])}\n`);
  }
};

const configOptions = [
  {
    id: "model",
    name: "Model",
    category: "model",
    type: "select",
    currentValue: "small",
    options: [
      { value: "small", name: "Small" },
      { value: "large", name: "Large" },
    ],
  },
];
const modes = {
  currentModeId: "default",
  availableModes: [
    { id: "default", name: "Ask first" },
    { id: "auto", name: "Auto" },
  ],
};

let stop = () => undefined;
const never = () => new Promise(() => setInterval(() => undefined, 1000));

const app = agent({ name: "fake" })
  .onRequest(methods.agent.initialize, async () => {
    if (start === "hang") {
      await never();
    }
    return {
      protocolVersion: PROTOCOL_VERSION,
      agentCapabilities: { loadSession: true },
      authMethods: [],
    };
  })
  .onRequest(methods.agent.session.new, ({ params }) => {
    log("new", params.cwd);
    return { sessionId: `fake-${process.pid}`, modes, configOptions };
  })
  .onRequest(methods.agent.session.load, async ({ params, client }) => {
    log("load", params.sessionId);
    if (params.sessionId === "forgotten") {
      throw new Error("no such session");
    }
    await client.notify(methods.client.session.update, {
      sessionId: params.sessionId,
      update: {
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text: "REPLAYED" },
      },
    });
    return { modes, configOptions };
  })
  .onRequest(methods.agent.session.setConfigOption, ({ params }) => {
    log("config", [params.configId, params.value]);
    return { configOptions };
  })
  .onRequest(methods.agent.session.setMode, ({ params }) => {
    log("mode", params.modeId);
    return {};
  })
  .onNotification(methods.agent.session.cancel, () => {
    log("cancel", null);
    stop();
  })
  .onRequest(methods.agent.session.prompt, async ({ params, client }) => {
    const { sessionId, prompt } = params;
    const text = prompt.find(({ type }) => type === "text")?.text ?? "";
    log("prompt", prompt);

    const update = (value) =>
      client.notify(methods.client.session.update, { sessionId, update: value });
    const say = (words) =>
      update({
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text: words },
      });

    if (text.includes("crash")) {
      await say("Half a ");
      console.error("segmentation fault");
      setTimeout(() => process.exit(9), 50);
      await never();
    }
    if (text.includes("hang")) {
      await say("Let me think");
      await never();
    }
    if (text.includes("slow")) {
      await say("Counting");
      const stopped = new Promise((resolve) => (stop = resolve));
      await stopped;
      return { stopReason: "cancelled" };
    }
    if (text.includes("ask")) {
      const toolCall = { toolCallId: "t1", title: "Delete everything", kind: "execute" };
      await update({ sessionUpdate: "tool_call", status: "pending", ...toolCall });
      const { outcome } = await client.request(methods.client.session.requestPermission, {
        sessionId,
        toolCall,
        options: [
          { optionId: "yes", name: "Allow", kind: "allow_once" },
          { optionId: "no", name: "Reject", kind: "reject_once" },
        ],
      });
      await say(outcome.outcome === "selected" ? `Chosen: ${outcome.optionId}` : "Refused");
      return { stopReason: "end_turn" };
    }
    if (text.includes("table")) {
      await say("Here it is:\n\n| City | Trees |\n|---|---|\n| Oulu | 7 |\n");
      return { stopReason: "end_turn" };
    }

    const links = prompt.filter(({ type }) => type === "resource_link");
    await update({
      sessionUpdate: "agent_thought_chunk",
      content: { type: "text", text: "Easy." },
    });
    await say("You said: ");
    await say(text);
    if (links.length) {
      await say(` (${links.map(({ name }) => name).join(", ")})`);
    }
    await update({ sessionUpdate: "usage_update", used: 7, size: 200000 });
    return { stopReason: "end_turn" };
  });

app.connect(ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
