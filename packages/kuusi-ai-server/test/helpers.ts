import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import type { ChatEvent } from "../src/acpBridge.js";
import { ChatSession, type ChatSessionOptions } from "../src/chatSession.js";

const cleanups = new WeakMap<TestContext, Array<() => unknown>>();

/**
 * Undo something at the end of a test, the latest first: `t.after()` starts with
 * the oldest, and Windows cannot remove a folder in which an agent still runs.
 * One that fails does not keep the others, or an agent would run on for ever.
 */
const cleanUp = (t: TestContext, undo: () => unknown): void => {
  const known = cleanups.get(t);
  if (known) {
    known.push(undo);
    return;
  }
  const all = [undo];
  cleanups.set(t, all);
  t.after(async () => {
    const errors: unknown[] = [];
    for (const next of all.reverse()) {
      try {
        await next();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) {
      throw errors[0];
    }
  });
};

export const tempDir = (t: TestContext): string => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kuusi test-")));
  cleanUp(t, () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
};

const fakeAgent = fileURLToPath(new URL("./fakeAgent.mjs", import.meta.url));

/** Put the test agent on PATH under the name of a real one. */
export const installFakeAgent = (
  t: TestContext,
  { name = "claude-agent-acp", env = {} as Record<string, string> } = {},
): { log: () => Array<[string, unknown]> } => {
  const dir = tempDir(t);
  const logFile = path.join(dir, "log.jsonl");
  if (process.platform === "win32") {
    fs.writeFileSync(
      path.join(dir, `${name}.cmd`),
      `@"${process.execPath}" "${fakeAgent}" %*\r\n`,
    );
  } else {
    fs.writeFileSync(
      path.join(dir, name),
      `#!/bin/sh\nexec "${process.execPath}" "${fakeAgent}" "$@"\n`,
      { mode: 0o755 },
    );
  }

  const changed: Record<string, string> = {
    PATH: dir + path.delimiter + (process.env.PATH ?? ""),
    KUUSI_FAKE_LOG: logFile,
    KUUSI_FAKE_START: "",
    ...env,
  };
  const before = Object.keys(changed).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, changed);
  cleanUp(t, () => {
    for (const [key, value] of before) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  return {
    log: () =>
      fs.existsSync(logFile)
        ? fs
            .readFileSync(logFile, "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line) as [string, unknown])
        : [],
  };
};

/** A chat and what it sent, with a way to wait for an event. */
export const openChat = (
  t: TestContext,
  options: Partial<ChatSessionOptions> & { cwd: string },
): {
  chat: ChatSession;
  sent: ChatEvent[];
  workingDir: string;
  until: (matches: string | ((event: ChatEvent) => boolean), from?: number) => Promise<ChatEvent>;
} => {
  const sent: ChatEvent[] = [];
  const workingDir = options.workingDir ?? path.join(tempDir(t), "wd");
  const chat = new ChatSession((event) => sent.push(event), {
    ...options,
    workingDir,
  });
  cleanUp(t, () => chat.close());

  const until: ReturnType<typeof openChat>["until"] = async (matches, from = 0) => {
    const test =
      typeof matches === "string"
        ? (event: ChatEvent): boolean => event.type === matches
        : matches;
    for (const deadline = Date.now() + 10_000; ; ) {
      const found = sent.slice(from).find(test);
      if (found) {
        return found;
      }
      if (Date.now() > deadline) {
        throw new Error(`not sent: ${String(matches)}\n${JSON.stringify(sent, null, 1)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };

  return { chat, sent, workingDir, until };
};
