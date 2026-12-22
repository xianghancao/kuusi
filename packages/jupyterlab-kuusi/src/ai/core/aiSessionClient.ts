// Kuusi AI core — AC-1: no `@jupyterlab/*` / `@lumino/*`.
//
// Thin WebSocket client for the `/kuusi-ai/session` endpoint. Emits the Python
// bridge's plain-dict events (see jupyterlab_kuusi/ai/acp_bridge.py) and sends
// frontend actions. The socket is injectable so this is unit-testable with a fake.

export interface AiEvent {
  type: string;
  [key: string]: unknown;
}

/** Minimal surface of a WebSocket, so tests can inject a fake. */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: ((ev?: unknown) => void) | null;
  onclose: ((ev?: unknown) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
}

export type SocketFactory = (url: string) => SocketLike;

const defaultFactory: SocketFactory = (url) =>
  new WebSocket(url) as unknown as SocketLike;

export class AiSessionClient {
  private _socket: SocketLike | null = null;
  private _open = false;
  private _queue: string[] = [];

  constructor(
    private readonly url: string,
    private readonly onEvent: (event: AiEvent) => void,
    private readonly factory: SocketFactory = defaultFactory,
  ) {}

  connect(): void {
    const socket = this.factory(this.url);
    socket.onopen = () => {
      this._open = true;
      this.onEvent({ type: "socket_open" });
      const queued = this._queue;
      this._queue = [];
      for (const data of queued) {
        socket.send(data);
      }
    };
    socket.onclose = () => {
      const wasOpen = this._open;
      this._open = false;
      // 404 / missing server route never opens — still tell the UI so Connecting… clears.
      this.onEvent({ type: "socket_closed", was_open: wasOpen });
    };
    socket.onerror = () => {
      this.onEvent({ type: "socket_error" });
    };
    socket.onmessage = (ev) => {
      let parsed: AiEvent | null = null;
      try {
        parsed = JSON.parse(ev.data) as AiEvent;
      } catch {
        parsed = null;
      }
      if (parsed && typeof parsed.type === "string") {
        this.onEvent(parsed);
      }
    };
    this._socket = socket;
  }

  // Buffer until the socket is OPEN — sending while CONNECTING throws.
  private _send(obj: Record<string, unknown>): void {
    const data = JSON.stringify(obj);
    if (this._open && this._socket) {
      this._socket.send(data);
    } else {
      this._queue.push(data);
    }
  }

  /** `refs` are workspace-relative file paths to attach as resource links, so the
   * agent reads them as context for this prompt (from `@mentions` / drag-drop). */
  prompt(text: string, refs: string[] = []): void {
    this._send({ action: "prompt", text, refs });
  }

  resolvePermission(toolCallId: string, optionId: string | null): void {
    this._send({ action: "permission", tool_call_id: toolCallId, option_id: optionId });
  }

  cancel(): void {
    this._send({ action: "cancel" });
  }

  setConfigOption(configId: string, value: string): void {
    this._send({ action: "config", config_id: configId, value });
  }

  /** Change the agent's real ACP session mode (the dedicated `session/set_mode`
   * RPC — the permission posture an agent like Cursor's Auto/Manual switch
   * actually lives behind), as opposed to `setConfigOption`, which is a
   * separate, unrelated ACP mechanism for arbitrary agent settings. */
  setSessionMode(modeId: string): void {
    this._send({ action: "mode", mode_id: modeId });
  }

  /** `silent` saves (autosave) suppress the "Saved." note in the UI. `queue`/
   * `queueHold` are optional so a caller with nothing new to report can still
   * just save the transcript — the server keeps whatever it already has. */
  save(
    silent = false,
    queue?: Array<{ id: string; text: string; refs: string[]; queued_at: number }>,
    queueHold?: boolean,
  ): void {
    const payload: Record<string, unknown> = { action: "save", silent };
    if (queue !== undefined) {
      payload.queue = queue;
    }
    if (queueHold !== undefined) {
      payload.queue_hold = queueHold;
    }
    this._send(payload);
  }

  /** The `.agent` file was renamed: tell the server so autosave and the save on
   * close go to the new name instead of recreating the old one. */
  renameAgent(path: string): void {
    this._send({ action: "rename", path });
  }

  listWorkspace(): void {
    this._send({ action: "list_workspace" });
  }

  /** Spawn the agent now (on chat open) so it advertises its model/mode options
   * before the first prompt, instead of appearing only after you start chatting. */
  startAgent(): void {
    this._send({ action: "start_agent" });
  }

  /** Stop the ACP subprocess; the Jupyter websocket stays open. */
  stopAgent(): void {
    this._send({ action: "stop_agent" });
  }

  close(): void {
    this._socket?.close();
    this._socket = null;
    this._open = false;
    this._queue = [];
  }
}
