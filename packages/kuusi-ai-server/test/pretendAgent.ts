import type { AgentCallbacks, Connect, OpenedSession } from "../src/acpBridge.js";

/** An agent inside the test, for what the real program in fakeAgent.mjs cannot do. */
export const pretendAgent = (
  options: {
    opened?: OpenedSession;
    /** What a prompt does; says "Hello world" when left out. */
    prompt?: (callbacks: AgentCallbacks) => Promise<void>;
  } = {},
): {
  connect: Connect;
  calls: Array<[string, unknown]>;
  callbacks: () => AgentCallbacks;
  /** End the program behind everyone's back. */
  die: () => void;
} => {
  const calls: Array<[string, unknown]> = [];
  let last: AgentCallbacks | null = null;
  let alive = false;

  const connect: Connect = async (command, _cwd, callbacks) => {
    calls.push(["connect", command]);
    last = callbacks;
    alive = true;
    const say = (text: string): void =>
      callbacks.sessionUpdate("sess-1", {
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text },
      });
    return {
      initialize: async () => undefined,
      newSession: async () => {
        calls.push(["new", null]);
        return { sessionId: "sess-1", ...options.opened };
      },
      loadSession: async (_dir, id) => {
        calls.push(["load", id]);
        return options.opened;
      },
      prompt: async (_id, prompt) => {
        calls.push(["prompt", prompt]);
        if (options.prompt) {
          await options.prompt(callbacks);
        } else {
          say("Hello ");
          say("world");
        }
        return { stopReason: "end_turn" };
      },
      cancel: async () => void calls.push(["cancel", null]),
      setConfigOption: async (_id, key, value) => void calls.push(["config", [key, value]]),
      setMode: async (_id, mode) => void calls.push(["mode", mode]),
      isAlive: () => alive,
      close: async () => {
        alive = false;
        calls.push(["close", null]);
      },
    };
  };

  return { connect, calls, callbacks: () => last!, die: () => (alive = false) };
};
