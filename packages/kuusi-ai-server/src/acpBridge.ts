/**
 * One agent, spoken to over the Agent Client Protocol (ACP).
 *
 * What the agent reports becomes plain events, the ones the chat page knows from
 * the Python server (`jupyterlab_kuusi/ai/acp_bridge.py`): same names, same
 * fields, snake_case. Keep the two alike.
 */
import type { ChildProcess } from "node:child_process";
import { Readable, Writable } from "node:stream";

import {
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type ContentBlock,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type SessionConfigOption,
  type SessionModeState,
  type SessionUpdate,
} from "@agentclientprotocol/sdk";

import { startAgent, stopAgentProcess } from "./agents.js";
import type { FileResource } from "./workspaceFiles.js";

export type ChatEvent = { type: string; [key: string]: unknown };
export type Emit = (event: ChatEvent) => void;

/** The option chosen for a permission request, or null to refuse. */
export type PermissionResolver = (event: ChatEvent) => Promise<string | null>;

/** The part of ACP that Kuusi uses. Tests put a pretend agent behind it. */
export type AgentConnection = {
  initialize(): Promise<unknown>;
  newSession(cwd: string): Promise<OpenedSession & { sessionId: string }>;
  loadSession(cwd: string, sessionId: string): Promise<OpenedSession | null | undefined>;
  prompt(sessionId: string, prompt: ContentBlock[]): Promise<{ stopReason?: string }>;
  cancel(sessionId: string): Promise<void>;
  setConfigOption(sessionId: string, configId: string, value: string): Promise<void>;
  setMode(sessionId: string, modeId: string): Promise<void>;
  /** False once the agent's program is known to have ended. */
  isAlive(): boolean;
  close(): Promise<void>;
};

export type OpenedSession = {
  modes?: SessionModeState | null;
  configOptions?: SessionConfigOption[] | null;
};

/** What the agent calls on our side. */
export type AgentCallbacks = {
  sessionUpdate(sessionId: string, update: SessionUpdate): void;
  requestPermission(request: RequestPermissionRequest): Promise<RequestPermissionResponse>;
};

export type Connect = (
  command: readonly string[],
  cwd: string,
  callbacks: AgentCallbacks,
) => Promise<AgentConnection>;

const contentText = (content: ContentBlock): string =>
  content.type === "text" ? content.text : `<${content.type}>`;

/** camelCase fields to the snake_case ones of the Python models. */
const snakeCase = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(snakeCase);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, field]) => key !== "_meta" && field !== null && field !== undefined)
      .map(([key, field]) => [
        key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
        snakeCase(field),
      ]),
  );
};

const configToEvents = (
  options: SessionConfigOption[] | null | undefined,
): Array<Record<string, unknown>> =>
  (options ?? []).map((option) => snakeCase(option) as Record<string, unknown>);

/** The event for an update of the agent, or null for one the page has no use for. */
export const updateToEvent = (
  sessionId: string,
  update: SessionUpdate,
): ChatEvent | null => {
  const session_id = sessionId;

  switch (update.sessionUpdate) {
    case "agent_message_chunk":
      return { type: "text", session_id, text: contentText(update.content) };
    case "agent_thought_chunk":
      return { type: "thought", session_id, text: contentText(update.content) };
    case "tool_call":
    case "tool_call_update":
      return {
        type: "tool_call",
        session_id,
        phase: update.sessionUpdate === "tool_call" ? "start" : "progress",
        tool_call_id: update.toolCallId,
        title: update.title ?? null,
        kind: update.kind ?? null,
        status: update.status ?? null,
      };
    case "usage_update":
      return {
        type: "usage",
        session_id,
        used: update.used,
        size: update.size,
        cost: update.cost
          ? { amount: update.cost.amount, currency: update.cost.currency }
          : null,
      };
    case "current_mode_update":
      return { type: "mode", session_id, current_mode_id: update.currentModeId };
    case "available_commands_update":
      return {
        type: "commands",
        session_id,
        commands: (update.availableCommands ?? [])
          .filter(({ name }) => name)
          .map(({ name, description }) => ({
            name,
            ...(description ? { description } : {}),
          })),
      };
    case "config_option_update":
      return {
        type: "config",
        session_id,
        config_options: configToEvents(update.configOptions),
      };
    default:
      return null;
  }
};

/** Start the agent's program and connect to it. */
export const connectToProgram: Connect = async (command, cwd, callbacks) => {
  const child: ChildProcess = startAgent(command, cwd);

  // The end of what it writes to stderr explains a sudden end best.
  let complaint = "";
  child.stderr?.setEncoding("utf8").on("data", (text: string) => {
    complaint = (complaint + text).slice(-2000);
  });
  // Writing to a program that is gone must not take the host down.
  child.stdin?.on("error", () => undefined);

  await new Promise<void>((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
  child.on("error", () => undefined);

  const connection = client({ name: "Kuusi AI" })
    .onNotification(methods.client.session.update, ({ params }) => {
      callbacks.sessionUpdate(params.sessionId, params.update);
    })
    .onRequest(methods.client.session.requestPermission, ({ params }) =>
      callbacks.requestPermission(params),
    )
    .connect(
      ndJsonStream(
        Writable.toWeb(child.stdin!) as WritableStream<Uint8Array>,
        Readable.toWeb(child.stdout!) as ReadableStream<Uint8Array>,
      ),
    );
  const { agent } = connection;

  const explain = async <T>(answer: Promise<T>): Promise<T> => {
    try {
      return await answer;
    } catch (error) {
      if (!connection.signal.aborted && child.exitCode === null) {
        throw error;
      }
      const last = complaint.trim().split("\n").slice(-3).join("\n");
      throw new Error(`The agent stopped${last ? `: ${last}` : ""}`, { cause: error });
    }
  };

  return {
    initialize: () =>
      explain(
        agent.request(methods.agent.initialize, {
          protocolVersion: PROTOCOL_VERSION,
          clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } },
          clientInfo: { name: "Kuusi AI", version: "0.0.1" },
        }),
      ),
    newSession: (dir) =>
      explain(agent.request(methods.agent.session.new, { cwd: dir, mcpServers: [] })),
    loadSession: (dir, sessionId) =>
      explain(
        agent.request(methods.agent.session.load, {
          cwd: dir,
          sessionId,
          mcpServers: [],
        }),
      ),
    prompt: (sessionId, prompt) =>
      explain(agent.request(methods.agent.session.prompt, { sessionId, prompt })),
    cancel: (sessionId) => agent.notify(methods.agent.session.cancel, { sessionId }),
    setConfigOption: async (sessionId, configId, value) => {
      await explain(
        agent.request(methods.agent.session.setConfigOption, {
          sessionId,
          configId,
          value,
        }),
      );
    },
    setMode: async (sessionId, modeId) => {
      await explain(agent.request(methods.agent.session.setMode, { sessionId, modeId }));
    },
    isAlive: () =>
      child.exitCode === null &&
      child.signalCode === null &&
      !connection.signal.aborted,
    close: async () => {
      await stopAgentProcess(child);
      connection.close();
    },
  };
};

export type AcpBridgeOptions = {
  command: readonly string[];
  cwd: string;
  resolvePermission?: PermissionResolver;
  connect?: Connect;
  /** Go on with this session of the agent instead of a new one. */
  resumeSessionId?: string | null;
};

/** A running agent with one session. */
export class AcpBridge {
  private _connection: AgentConnection | null = null;
  private _sessionId: string | null = null;
  /** While a session loads, the agent repeats the whole chat. It is on screen. */
  private _replaying = false;
  private _closed = false;
  private _closing: Promise<void> | null = null;

  constructor(
    private readonly _onEvent: Emit,
    private readonly _options: AcpBridgeOptions,
  ) {}

  get sessionId(): string | null {
    return this._sessionId;
  }

  get isAlive(): boolean {
    return this._connection?.isAlive() ?? true;
  }

  /** Nothing is heard from an agent that was given up on. */
  private _emit(event: ChatEvent): void {
    if (!this._closed) {
      this._onEvent(event);
    }
  }

  private readonly _callbacks: AgentCallbacks = {
    sessionUpdate: (sessionId, update) => {
      const event = this._replaying ? null : updateToEvent(sessionId, update);
      if (event) {
        this._emit(event);
      }
    },
    requestPermission: async ({ sessionId, toolCall, options }) => {
      const event: ChatEvent = {
        type: "permission_request",
        session_id: sessionId,
        tool_call_id: toolCall.toolCallId,
        title: toolCall.title ?? null,
        options: options.map(({ optionId, name, kind }) => ({
          option_id: optionId,
          name,
          kind,
        })),
      };
      this._emit(event);

      const chosen = this._closed
        ? null
        : ((await this._options.resolvePermission?.(event)) ?? null);
      return chosen !== null && options.some(({ optionId }) => optionId === chosen)
        ? { outcome: { outcome: "selected", optionId: chosen } }
        : { outcome: { outcome: "cancelled" } };
    },
  };

  async start(): Promise<void> {
    const { command, cwd, connect = connectToProgram } = this._options;
    this._connection = await connect(command, cwd, this._callbacks);

    try {
      if (this._closed) {
        throw new Error("The agent was stopped");
      }
      await this._connection.initialize();
      this._announce(await this._openSession(this._connection));
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  private async _openSession(connection: AgentConnection): Promise<OpenedSession> {
    const { cwd, resumeSessionId } = this._options;

    if (resumeSessionId) {
      try {
        this._replaying = true;
        const loaded = await connection.loadSession(cwd, resumeSessionId);
        this._sessionId = resumeSessionId;
        this._emit({ type: "session", session_id: resumeSessionId, resumed: true });
        return loaded ?? {};
      } catch (error) {
        if (this._closed || !connection.isAlive()) {
          throw error;
        }
        // Forgotten or not supported: the chat goes on without its memory.
        this._emit({ type: "resume_failed", message: messageOf(error) });
      } finally {
        this._replaying = false;
      }
    }

    const session = await connection.newSession(cwd);
    this._sessionId = session.sessionId;
    this._emit({ type: "session", session_id: session.sessionId });
    return session;
  }

  /** Tell the page which modes and options the agent offers. */
  private _announce({ modes, configOptions }: OpenedSession): void {
    const session_id = this._sessionId;

    if (modes) {
      this._emit({
        type: "modes",
        session_id,
        current_mode_id: modes.currentModeId,
        available_modes: (modes.availableModes ?? []).map(({ id, name }) => ({ id, name })),
      });
    }

    // An agent with real modes may list "mode" as an option as well: one is enough.
    const options = configToEvents(configOptions).filter(
      ({ id }) => !modes || id !== "mode",
    );
    if (options.length > 0) {
      this._emit({ type: "config", session_id, config_options: options });
    }
  }

  private _started(): { connection: AgentConnection; sessionId: string } {
    if (!this._connection || this._sessionId === null) {
      throw new Error("The agent has not been started");
    }
    return { connection: this._connection, sessionId: this._sessionId };
  }

  /** Send a prompt. Resolves when the turn is over; a failure is also an event. */
  async prompt(text: string, resources: readonly FileResource[] = []): Promise<void> {
    const { connection, sessionId } = this._started();
    const prompt: ContentBlock[] = [
      { type: "text", text },
      ...resources.map(
        ({ uri, name, mimeType }): ContentBlock => ({
          type: "resource_link",
          uri,
          name,
          ...(mimeType ? { mimeType } : {}),
        }),
      ),
    ];

    try {
      const { stopReason } = await connection.prompt(sessionId, prompt);
      this._emit({ type: "done", session_id: sessionId, stop_reason: stopReason ?? null });
    } catch (error) {
      this._emit({ type: "error", session_id: sessionId, message: messageOf(error) });
      throw error;
    }
  }

  async cancel(): Promise<void> {
    if (this._connection && this._sessionId !== null) {
      await this._connection.cancel(this._sessionId);
    }
  }

  async setConfigOption(configId: string, value: string): Promise<void> {
    const { connection, sessionId } = this._started();
    await connection.setConfigOption(sessionId, configId, value);
  }

  async setMode(modeId: string): Promise<void> {
    const { connection, sessionId } = this._started();
    await connection.setMode(sessionId, modeId);
  }

  async close(): Promise<void> {
    this._closed = true;
    if (this._connection) {
      await (this._closing ??= this._connection.close());
    }
  }
}

/** What went wrong, with the detail that agents hide in `data`. */
export const messageOf = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const { data } = error as { data?: unknown };
  const detail =
    typeof data === "string"
      ? data
      : typeof data === "object" && data !== null
        ? ((data as { details?: unknown }).details ?? (data as { message?: unknown }).message)
        : undefined;
  return typeof detail === "string" && detail && !error.message.includes(detail)
    ? `${error.message}: ${detail}`
    : error.message;
};
