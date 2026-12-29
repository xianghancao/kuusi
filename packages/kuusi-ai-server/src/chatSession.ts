/**
 * One chat: the page on one side, an agent on the other, and the `.agent` file
 * the chat is kept in. Actions come in through `handle()`, events go out through
 * `send`; how they travel is the host's business.
 *
 * Follows `jupyterlab_kuusi/ai/chat_session.py`: keep the two alike.
 */
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";

import {
  AcpBridge,
  messageOf,
  type ChatEvent,
  type Connect,
  type Emit,
} from "./acpBridge.js";
import {
  appendMessage,
  initWorkingDir,
  newManifest,
  now,
  pack,
  peekConversation,
  readConversation,
  readEnvironment,
  readManifest,
  setAgentId,
  setEnvironment,
  setModel,
  setSessionId,
  unpack,
  type JsonObject,
} from "./agentBundle.js";
import { agentCommand, AgentNotFoundError, DEFAULT_AGENT, findProgram } from "./agents.js";
import { listFiles, resolveReferences, type FileResource } from "./workspaceFiles.js";

/**
 * How long an agent may be silent in the middle of a turn. A program that hangs
 * (often after a long pause, when its own connection has died) says nothing at
 * all, and the page would show "Working…" for ever. Long on purpose: one slow
 * tool can be silent for minutes.
 */
const SILENCE_LIMIT_MS = 240_000;

export type ChatSessionOptions = {
  /** Where the agent works. */
  cwd: string;
  /** Where the chat is kept while it is open. Emptied by `close()`. */
  workingDir: string;
  /** The `.agent` file to open and to save to. */
  agentPath?: string | null;
  agentId?: string;
  title?: string;
  /** For tests: a pretend agent. */
  connect?: Connect;
  silenceLimitMs?: number;
};

export type ChatAction = { action?: unknown; [key: string]: unknown };

const messageId = (): string => `msg_${randomUUID().slice(0, 8)}`;

const hasContent = (file: string): boolean => {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
};

export class ChatSession {
  private _agentPath: string | null;
  private readonly _agentId: string;
  private readonly _command: readonly [string, ...string[]];

  private _bridge: AcpBridge | null = null;
  private _starting: Promise<AcpBridge> | null = null;
  /** The agent behind `_starting`, to be able to end one that never answers. */
  private _incoming: AcpBridge | null = null;
  private _resumeSessionId: string | null = null;

  /** Agents on their way out: a stuck one takes a while. */
  private readonly _ending = new Set<Promise<void>>();

  /** Open questions to the user, by tool call. */
  private readonly _permissions = new Map<string, (optionId: string | null) => void>();

  private _text = "";
  private _thought = "";
  private _usage: JsonObject | null = null;
  private _lastHeard = 0;
  /** The turn that is running; a turn that was given up on is no longer it. */
  private _turn: symbol | null = null;
  /** Looks for silence during a turn. */
  private _watch: ReturnType<typeof setInterval> | undefined;

  private _ready: Promise<void> | null = null;
  /** False until the file has been read: what could not be opened is not replaced. */
  private _opened = false;
  private _queue: Promise<void> = Promise.resolve();
  private _closed = false;

  constructor(
    private readonly _send: Emit,
    private readonly _options: ChatSessionOptions,
  ) {
    this._agentPath = _options.agentPath ?? null;
    this._agentId = _options.agentId ?? DEFAULT_AGENT;
    this._command = agentCommand(this._agentId);
  }

  // --- opening and closing ---------------------------------------------------

  /** Open the chat's file, or begin a new chat. Does not start the agent. */
  start(): Promise<void> {
    this._ready ??= this._open();
    return this._ready;
  }

  private async _open(): Promise<void> {
    const { workingDir, title } = this._options;
    const file = this._agentPath;

    if (!file || !hasContent(file)) {
      initWorkingDir(workingDir, newManifest(title));
      this._opened = true;
      return;
    }

    // The conversation first: a bundle with large artifacts takes a while.
    let shown: JsonObject[] = [];
    try {
      shown = peekConversation(file);
    } catch {
      // unpack() reports what is wrong.
    }
    if (shown.length > 0) {
      this._send({ type: "history", messages: shown });
      await new Promise((resolve) => setImmediate(resolve));
    }

    unpack(file, workingDir);
    this._opened = true;

    const { agent_session_id: resume } = readManifest(workingDir);
    this._resumeSessionId = resume ? String(resume) : null;

    const queue = readEnvironment(workingDir, "queue.json");
    if (queue) {
      this._send({ type: "queue", items: queue.items ?? [], hold: Boolean(queue.hold) });
    }
  }

  /** Stop the agent, save the chat and remove its working directory. */
  async close(): Promise<void> {
    if (this._closed) {
      return;
    }
    this._closed = true;
    this._refusePermissions();
    await this._incoming?.close();
    await this._ready?.catch(() => undefined);
    this._turn = null;
    clearInterval(this._watch);
    this._keepUnfinishedReply();

    let kept = false;
    try {
      kept = this._save();
    } finally {
      await this._dropAgent();
      // No agent outlives its chat, not even one that was just given up on.
      await this._starting?.catch(() => undefined);
      await Promise.all(this._ending);
      // Without a file to save to, or if saving failed, the messages stay here.
      if (kept || !this._hasMessages()) {
        fs.rmSync(this._options.workingDir, { recursive: true, force: true });
      }
    }
  }

  /** The file was renamed: from now on, save there. */
  setAgentPath(file: string): void {
    this._agentPath = file;
  }

  private _hasMessages(): boolean {
    try {
      return readConversation(this._options.workingDir).messages.length > 0;
    } catch {
      return true;
    }
  }

  /**
   * Save, unless the file has more messages than this session: another window
   * with the same chat got further. True when the file has everything.
   */
  private _save(): boolean {
    const file = this._agentPath;
    if (!file || !this._opened) {
      return false;
    }

    if (hasContent(file)) {
      let saved = 0;
      try {
        saved = peekConversation(file).length;
      } catch {
        // Unreadable: replace it.
      }
      if (saved > readConversation(this._options.workingDir).messages.length) {
        return true;
      }
    }

    pack(this._options.workingDir, file);
    return true;
  }

  // --- the agent -------------------------------------------------------------

  /** The running agent, started if need be. Tells the page when it cannot be. */
  private _agent(): Promise<AcpBridge> {
    if (this._bridge?.isAlive) {
      return Promise.resolve(this._bridge);
    }
    // One start for everyone who asks at the same time.
    this._starting ??= this._startAgent().finally(() => {
      this._starting = null;
    });
    return this._starting;
  }

  private async _startAgent(): Promise<AcpBridge> {
    // It may have ended by itself, after a long pause for example.
    await this._dropAgent();
    const [binary] = this._command;
    const { cwd, workingDir, connect } = this._options;

    if (!connect && findProgram(binary) === null) {
      this._send({ type: "agent_status", available: false, binary });
      throw new AgentNotFoundError(binary);
    }

    const bridge = new AcpBridge((event) => this._onEvent(event), {
      command: this._command,
      cwd,
      connect,
      resumeSessionId: this._resumeSessionId,
      resolvePermission: (event) => this._askPermission(event),
    });

    const limit = this._options.silenceLimitMs ?? SILENCE_LIMIT_MS;
    const impatience = setTimeout(() => void bridge.close(), limit);
    this._incoming = bridge;
    try {
      await bridge.start();
    } catch (error) {
      this._send({
        type: "agent_status",
        available: false,
        binary,
        // The program is there but would not start: offer to connect again.
        ...(error instanceof AgentNotFoundError ? {} : { stopped: true }),
        message: messageOf(error),
      });
      throw error;
    } finally {
      clearTimeout(impatience);
      this._incoming = null;
    }

    if (this._closed) {
      await bridge.close();
      throw new Error("The chat was closed");
    }

    this._bridge = bridge;
    this._send({ type: "agent_status", available: true, binary });
    setAgentId(workingDir, this._agentId);
    if (bridge.sessionId) {
      setSessionId(workingDir, bridge.sessionId);
      this._resumeSessionId = bridge.sessionId;
    }
    return bridge;
  }

  private async _dropAgent(): Promise<void> {
    const bridge = this._bridge;
    this._bridge = null;
    this._refusePermissions();
    if (!bridge) {
      return;
    }
    const ending = bridge.close().catch(() => undefined);
    this._ending.add(ending);
    await ending;
    this._ending.delete(ending);
  }

  private async _stopAgent(): Promise<void> {
    await this._starting?.catch(() => undefined);
    this._turn = null;
    this._keepUnfinishedReply();
    await this._dropAgent();
    this._send({
      type: "agent_status",
      available: false,
      stopped: true,
      binary: this._command[0],
    });
  }

  // --- from the page ---------------------------------------------------------

  /** Take an action of the page. Never rejects; a failure is sent as an event. */
  handle(action: ChatAction): Promise<void> {
    // An answer or a stop must not wait for what it is about.
    if (action.action === "permission" || action.action === "cancel") {
      return this._try(action);
    }
    if (action.action === "stop_agent") {
      // The queue may be waiting for this very agent.
      void this._incoming?.close();
    }
    this._queue = this._queue.then(() => this._try(action));
    return this._queue;
  }

  private async _try(action: ChatAction): Promise<void> {
    try {
      await this.start();
      if (!this._closed) {
        await this._do(action);
      }
    } catch (error) {
      this._send({ type: "error", message: messageOf(error) });
    }
  }

  private async _do(message: ChatAction): Promise<void> {
    const { workingDir, cwd } = this._options;

    switch (message.action) {
      case "prompt": {
        const text = String(message.text ?? "");
        const resources = resolveReferences(cwd, message.refs);
        this._keepUnfinishedReply();
        appendMessage(workingDir, {
          id: messageId(),
          role: "user",
          timestamp: now(),
          content: {
            text,
            ...(resources.length ? { refs: resources.map((file) => file.path) } : {}),
          },
        });
        // Not awaited: permissions and "stop" have to get through meanwhile.
        void this._runTurn(text, resources);
        return;
      }
      case "permission": {
        const id = String(message.tool_call_id);
        const answer = this._permissions.get(id);
        this._permissions.delete(id);
        answer?.(typeof message.option_id === "string" ? message.option_id : null);
        return;
      }
      case "cancel":
        if (this._bridge) {
          await this._bridge.cancel();
        } else if (this._turn) {
          // Stopped before the agent was even up: it will not get the prompt.
          this._turn = null;
          this._send({ type: "done", stop_reason: "cancelled" });
        }
        return;
      case "config": {
        const { config_id: id, value } = message;
        if (typeof id !== "string" || !id || typeof value !== "string") {
          return;
        }
        await this._bridge?.setConfigOption(id, value);
        if (id === "model" && value) {
          setModel(workingDir, value);
        }
        return;
      }
      case "mode":
        if (typeof message.mode_id === "string" && message.mode_id) {
          await this._bridge?.setMode(message.mode_id);
        }
        return;
      case "save":
        if (this._agentPath) {
          if ("queue" in message || "queue_hold" in message) {
            setEnvironment(workingDir, {
              "queue.json": {
                items: message.queue ?? [],
                hold: Boolean(message.queue_hold),
              },
            });
          }
          this._save();
          this._send({
            type: "saved",
            path: this._agentPath,
            silent: Boolean(message.silent),
          });
        }
        return;
      case "list_workspace":
        this._send({ type: "workspace_files", files: listFiles(cwd) });
        return;
      case "start_agent":
        // The page has heard already if it fails.
        await this._agent().catch(() => undefined);
        return;
      case "stop_agent":
        await this._stopAgent();
        return;
      default:
    }
  }

  // --- a turn ----------------------------------------------------------------

  private async _runTurn(text: string, resources: FileResource[]): Promise<void> {
    const turn = Symbol("turn");
    this._turn = turn;

    let bridge: AcpBridge;
    try {
      bridge = await this._agent();
    } catch (error) {
      // The page is waiting for the end of this turn, not only for a banner.
      if (this._turn === turn) {
        this._send({ type: "error", message: messageOf(error) });
      }
      return;
    }
    if (this._turn !== turn) {
      return;
    }

    // From here on, silence counts.
    const limit = this._options.silenceLimitMs ?? SILENCE_LIMIT_MS;
    this._lastHeard = Date.now();
    clearInterval(this._watch);
    const watch = setInterval(
      () => {
        if (this._turn !== turn) {
          clearInterval(watch);
        } else if (this._permissions.size > 0) {
          // The agent is waiting for the user, who may take as long as they like.
          this._lastHeard = Date.now();
        } else if (Date.now() - this._lastHeard >= limit) {
          clearInterval(watch);
          this._giveUp(limit);
        }
      },
      Math.min(5000, limit / 4),
    );
    this._watch = watch;

    try {
      await bridge.prompt(text, resources);
    } catch {
      // Sent as an event by the bridge.
      if (this._turn === turn) {
        this._keepUnfinishedReply();
      }
    } finally {
      clearInterval(watch);
      if (this._turn === turn) {
        this._turn = null;
      }
    }
  }

  private _giveUp(limit: number): void {
    this._turn = null;
    this._keepUnfinishedReply();
    this._send({
      type: "error",
      message:
        `No response from the agent for over ${Math.round(limit / 1000)}s — ` +
        "it may have become unresponsive (common after the chat has sat idle " +
        "for a while). Restarted it; send your message again.",
    });
    void this._dropAgent();
  }

  private _askPermission({ tool_call_id: id }: ChatEvent): Promise<string | null> {
    return new Promise((resolve) => {
      const key = String(id);
      this._permissions.get(key)?.(null);
      this._permissions.set(key, resolve);
    });
  }

  private _refusePermissions(): void {
    this._permissions.forEach((answer) => answer(null));
    this._permissions.clear();
  }

  // --- from the agent --------------------------------------------------------

  private _onEvent(event: ChatEvent): void {
    this._lastHeard = Date.now();

    switch (event.type) {
      case "text":
        this._text += String(event.text ?? "");
        break;
      case "thought":
        this._thought += String(event.text ?? "");
        break;
      case "usage":
        this._usage = { used: event.used, size: event.size, cost: event.cost };
        break;
      case "done":
        this._keepUnfinishedReply();
        break;
      default:
    }

    this._send(event);
  }

  /** Write what the agent has said in this turn into the conversation. */
  private _keepUnfinishedReply(): void {
    const [text, thought, usage] = [this._text, this._thought, this._usage];
    this._text = "";
    this._thought = "";
    this._usage = null;

    if (text || thought) {
      appendMessage(this._options.workingDir, {
        id: messageId(),
        role: "assistant",
        timestamp: now(),
        content: { text, ...(thought ? { thinking: thought } : {}) },
        ...(usage ? { usage } : {}),
      });
    }
  }
}
