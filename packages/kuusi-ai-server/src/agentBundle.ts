/**
 * `.agent` files (docs/agent-specification.md, version 1.1).
 *
 * A chat lives in a working directory: `conversation.jsonl`, appended to as it
 * goes, plus `environment/` and `artifacts/`. Saving packs that directory into a
 * ZIP, the `.agent` file, written beside the old one and then renamed over it.
 *
 * The Python server (`jupyterlab_kuusi/ai/agent_bundle.py`) reads and writes the
 * same files: a change here needs the same change there.
 */
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

import { unzipSync, zipSync, type Zippable } from "fflate";

export const SPEC_VERSION = "1.1";

const MANIFEST = "manifest.json";
/** The live form, one message a line. */
const CONVERSATION_JSONL = "conversation.jsonl";
/** The packed form, one JSON document. */
const CONVERSATION_JSON = "conversation.json";
const ENVIRONMENT_DIR = "environment";
const ARTIFACTS_DIR = "artifacts";

export type JsonObject = Record<string, unknown>;

export type Conversation = { messages: JsonObject[] };

/** Seconds, as Python's `time.time()`. */
export const now = (): number => Date.now() / 1000;

const dump = (value: unknown): string => JSON.stringify(value, null, 2);
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const newManifest = (
  title = "Untitled",
  options: { sessionId?: string; status?: string } = {},
): JsonObject => {
  const time = now();
  return {
    spec_version: SPEC_VERSION,
    session_id: options.sessionId ?? randomUUID(),
    created_at: time,
    updated_at: time,
    title,
    status: options.status ?? "ACTIVE",
  };
};

/**
 * One message a line. A last line cut short by a crash is left out: refusing the
 * whole chat for it would lose everything before it too.
 */
const parseLines = (text: string): JsonObject[] => {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  return lines.flatMap((line, index) => {
    try {
      return [JSON.parse(line) as JsonObject];
    } catch (error) {
      if (index === lines.length - 1) {
        return [];
      }
      throw error;
    }
  });
};

/** Where a file of the bundle goes, refusing paths that leave the directory. */
const memberPath = (workingDir: string, name: string): string => {
  const root = path.resolve(workingDir);
  const target = path.resolve(root, name);
  const relative = path.relative(root, target);

  if (
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative) ||
    path.posix.isAbsolute(name) ||
    path.win32.isAbsolute(name) ||
    /(^|[\\/])\.\.([\\/]|$)/.test(name)
  ) {
    throw new Error(`unsafe path in bundle: ${JSON.stringify(name)}`);
  }

  return target;
};

const writeInside = (
  workingDir: string,
  name: string,
  data: string | Uint8Array,
): void => {
  const target = memberPath(workingDir, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
};

// --- working directory -------------------------------------------------------

export const initWorkingDir = (
  workingDir: string,
  manifest: JsonObject = newManifest(),
): void => {
  fs.mkdirSync(workingDir, { recursive: true });
  fs.appendFileSync(path.join(workingDir, CONVERSATION_JSONL), "");
  fs.writeFileSync(path.join(workingDir, MANIFEST), dump(manifest));
};

/** The manifest, or an empty one when it is missing or unreadable. */
export const readManifest = (workingDir: string): JsonObject => {
  try {
    const value: unknown = JSON.parse(
      fs.readFileSync(path.join(workingDir, MANIFEST), "utf8"),
    );
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
};

const updateManifest = (workingDir: string, changes: JsonObject): void => {
  const file = path.join(workingDir, MANIFEST);
  const manifest = fs.existsSync(file) ? readManifest(workingDir) : newManifest();

  if (Object.entries(changes).every(([key, value]) => manifest[key] === value)) {
    return;
  }

  fs.writeFileSync(file, dump({ ...manifest, ...changes, updated_at: now() }));
};

/**
 * The agent's own session id, to resume the chat later. Not the manifest's
 * `session_id`, which names the bundle and no agent knows.
 */
export const setSessionId = (workingDir: string, sessionId: string): void =>
  updateManifest(workingDir, { agent_session_id: sessionId });

/** The agent (claude, codex, …) this chat used last. */
export const setAgentId = (workingDir: string, agentId: string): void =>
  updateManifest(workingDir, { agent_id: agentId });

/** The model chosen last. */
export const setModel = (workingDir: string, model: string): void =>
  updateManifest(workingDir, { model });

export const appendMessage = (workingDir: string, message: JsonObject): void => {
  fs.appendFileSync(
    path.join(workingDir, CONVERSATION_JSONL),
    `${JSON.stringify(message)}\n`,
  );
  if (fs.existsSync(path.join(workingDir, MANIFEST))) {
    updateManifest(workingDir, { updated_at: now() });
  }
};

export const writeArtifact = (
  workingDir: string,
  name: string,
  data: string | Uint8Array,
): void => {
  memberPath(path.join(workingDir, ARTIFACTS_DIR), name);
  writeInside(workingDir, `${ARTIFACTS_DIR}/${name}`, data);
};

/** Write `environment/<name>` files, each a JSON object. */
export const setEnvironment = (
  workingDir: string,
  environment: Record<string, JsonObject>,
): void => {
  for (const [name, value] of Object.entries(environment)) {
    writeInside(workingDir, `${ENVIRONMENT_DIR}/${name}`, dump(value));
  }
};

export const readEnvironment = (
  workingDir: string,
  name: string,
): JsonObject | null => {
  try {
    const value: unknown = JSON.parse(
      fs.readFileSync(path.join(workingDir, ENVIRONMENT_DIR, name), "utf8"),
    );
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
};

export const readConversation = (workingDir: string): Conversation => {
  const jsonl = path.join(workingDir, CONVERSATION_JSONL);
  if (fs.existsSync(jsonl)) {
    return { messages: parseLines(fs.readFileSync(jsonl, "utf8")) };
  }

  const json = path.join(workingDir, CONVERSATION_JSON);
  return fs.existsSync(json)
    ? { messages: messagesOf(JSON.parse(fs.readFileSync(json, "utf8"))) }
    : { messages: [] };
};

// --- the packed file ---------------------------------------------------------

const messagesOf = (conversation: unknown): JsonObject[] => {
  const messages = isObject(conversation) ? conversation.messages : conversation;
  return Array.isArray(messages) ? (messages as JsonObject[]) : [];
};

/** Files below `dir` as POSIX paths relative to it, sorted. */
const filesBelow = (dir: string): string[] =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((entry) =>
          entry.isDirectory()
            ? filesBelow(path.join(dir, entry.name)).map((below) => `${entry.name}/${below}`)
            : entry.isFile()
              ? [entry.name]
              : [],
        )
        .sort()
    : [];

/** Rename over an existing file; Windows refuses while a scanner has it open. */
const replaceFile = (from: string, to: string): void => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (attempt >= 5 || !/^(EPERM|EACCES|EBUSY)$/.test(code ?? "")) {
        throw error;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * 2 ** attempt);
    }
  }
};

/** Pack the working directory into `agentPath`: all of it, or no change. */
export const pack = (workingDir: string, agentPath: string): void => {
  const manifest = readManifest(workingDir);
  const files: Zippable = {
    [MANIFEST]: encode(dump(Object.keys(manifest).length ? manifest : newManifest())),
    [CONVERSATION_JSON]: encode(dump(readConversation(workingDir))),
  };

  for (const name of filesBelow(path.join(workingDir, ENVIRONMENT_DIR))) {
    if (name.endsWith(".json") && !name.includes("/")) {
      files[`${ENVIRONMENT_DIR}/${name}`] = fs.readFileSync(
        path.join(workingDir, ENVIRONMENT_DIR, name),
      );
    }
  }
  for (const name of filesBelow(path.join(workingDir, ARTIFACTS_DIR))) {
    files[`${ARTIFACTS_DIR}/${name}`] = fs.readFileSync(
      path.join(workingDir, ARTIFACTS_DIR, name),
    );
  }

  const parent = path.dirname(path.resolve(agentPath));
  fs.mkdirSync(parent, { recursive: true });
  const temporary = path.join(parent, `.kuusi-${randomUUID()}.tmp`);

  try {
    fs.writeFileSync(temporary, zipSync(files));
    replaceFile(temporary, agentPath);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
};

/** The named files of a bundle, without unpacking the others. */
const readMembers = (
  agentPath: string,
  wanted: (name: string) => boolean,
): Record<string, Uint8Array> =>
  unzipSync(fs.readFileSync(agentPath), {
    filter: ({ name }) => !name.endsWith("/") && wanted(name),
  });

export const peekManifest = (agentPath: string): JsonObject => {
  const bytes = readMembers(agentPath, (name) => name === MANIFEST)[MANIFEST];
  try {
    const value: unknown = bytes ? JSON.parse(decode(bytes)) : {};
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
};

const conversationIn = (members: Record<string, Uint8Array>): JsonObject[] => {
  if (members[CONVERSATION_JSONL]) {
    return parseLines(decode(members[CONVERSATION_JSONL]));
  }
  return members[CONVERSATION_JSON]
    ? messagesOf(JSON.parse(decode(members[CONVERSATION_JSON])))
    : [];
};

/** The messages only, to show a chat before a large bundle is unpacked. */
export const peekConversation = (agentPath: string): JsonObject[] =>
  conversationIn(
    readMembers(
      agentPath,
      (name) => name === CONVERSATION_JSONL || name === CONVERSATION_JSON,
    ),
  );

export const unpack = (agentPath: string, workingDir: string): void => {
  const members = readMembers(agentPath, () => true);
  const kept = Object.keys(members).filter(
    (name) =>
      name.startsWith(`${ENVIRONMENT_DIR}/`) || name.startsWith(`${ARTIFACTS_DIR}/`),
  );
  // Before anything is written, so that a bad bundle leaves nothing behind.
  kept.forEach((name) => memberPath(workingDir, name));

  fs.mkdirSync(workingDir, { recursive: true });
  if (members[MANIFEST]) {
    fs.writeFileSync(path.join(workingDir, MANIFEST), members[MANIFEST]);
  }
  fs.writeFileSync(
    path.join(workingDir, CONVERSATION_JSONL),
    conversationIn(members)
      .map((message) => `${JSON.stringify(message)}\n`)
      .join(""),
  );
  for (const name of kept) {
    writeInside(workingDir, name, members[name]!);
  }
};
