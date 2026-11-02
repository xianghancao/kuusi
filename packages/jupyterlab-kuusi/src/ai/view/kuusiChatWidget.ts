// Kuusi AI view layer — the chat widget (Lumino, no React).
//
// Connects the `/kuusi-ai/session` websocket, streams assistant text through the
// core StreamingBlocks, renders each block with a [+] button that inserts the
// block's RAW Markdown into the active document (the Kuusi AI differentiator).
//
// The transcript follows the grammar of Claude's terminal output rather than a
// chat app's: one left-aligned column, a marker glyph in a fixed gutter (`>` for
// the prompt, `✻` for thinking, `⏺` for a tool call), secondary lines dimmed and
// monospaced, and a tool call that updates its own line in place instead of
// stacking a new line per event.

import { Widget } from "@lumino/widgets";
import { MessageLoop } from "@lumino/messaging";
import { ServerConnection } from "@jupyterlab/services";
import { URLExt } from "@jupyterlab/coreutils";
import type { IRenderMimeRegistry } from "@jupyterlab/rendermime";

import { AiSessionClient, type AiEvent } from "../core/aiSessionClient";
import { StreamingBlocks } from "../core/streamingBlocks";
import { parseAIBlocks, type Block } from "../core/parseAIBlocks";
import { formatUsage, type UsageCost } from "../core/formatUsage";
import { ActiveDocTracker } from "./blockInsert";
import { getAiDefaults } from "../aiDefaults";
import { backendLabel, isKnownBackend } from "../aiBackends";

const MARKDOWN_MIME = "text/markdown";

// The MIME the JupyterLab file browser puts on a Lumino drag: an array of the
// dragged items' paths. (Private in @jupyterlab/filebrowser, so inlined here.)
const CONTENTS_MIME = "application/x-jupyter-icontents";

/** Minimal shape of a Lumino drag event — we only read the mime data and set the
 * drop action, so we avoid a hard dependency on @lumino/dragdrop's types. */
interface LuminoDragEvent extends Event {
  mimeData: { hasData(mime: string): boolean; getData(mime: string): unknown };
  dropAction: string;
  proposedAction: string;
}

/** Spinner frames and cadence of the status line under the transcript. */
const SPIN_FRAMES = ["·", "✢", "✳", "∗", "✻", "✽"];
const SPIN_MS = 140;

/** How far from the bottom still counts as "following the stream" (px). */
const FOLLOW_SLACK = 60;

const INSERT_TITLE = "Insert this block into the active document";

/** A block already on screen. `raw` is the current source (the [+] payload) and
 * `seq` discards async renders that a newer delta has superseded. */
interface RenderedBlock {
  raw: string;
  wrap: HTMLElement;
  body: HTMLElement;
  seq: number;
}

/** A run of assistant prose. One per uninterrupted stretch of `text` events, so
 * a tool call or a thought in between starts a new one. */
interface TextPart {
  kind: "text";
  el: HTMLElement;
  stream: StreamingBlocks;
  blocks: RenderedBlock[];
}

/** A collapsible group of a turn's activities — the thinking and tool calls.
 * Expanded and live while the turn runs; auto-collapsed to a one-line summary
 * when the turn finishes (unless the setting keeps activities expanded). */
interface ActivityGroup {
  el: HTMLDetailsElement;
  label: HTMLElement;
  body: HTMLElement;
  toolCount: number;
  /** The thought block currently streaming into this group, if any. */
  thoughtBody: HTMLElement | null;
  thoughtText: string;
}

/** One tool call's line, kept so later events update it in place. */
interface ToolRow {
  el: HTMLElement;
  title: HTMLElement;
  detail: HTMLElement;
}

/** ACP tool-call statuses → what the `⎿` line says. "completed" shows nothing:
 * the marker colour already says it finished. */
const TOOL_STATUS: Record<string, string> = {
  pending: "queued",
  in_progress: "running…",
  failed: "failed",
};

// --- copy-as-Markdown --------------------------------------------------- //

/** Elements that are UI chrome, never part of the copied Markdown. */
const COPY_SKIP = new Set(["BUTTON", "SUMMARY"]);
const COPY_SKIP_CLASS = [
  "jp-KuusiAi-insert",
  "jp-KuusiAi-activityHead",
  "jp-KuusiAi-tool",
  "jp-KuusiAi-toolDetail",
  "jp-KuusiAi-note",
  "jp-InternalAnchorLink", // the "¶" heading anchor rendermime adds
];

const codeLang = (code: Element): string => {
  const cls = code.getAttribute("class") ?? "";
  const m = /(?:language|lang|highlight-source)-([\w+-]+)/.exec(cls);
  return m ? m[1] : "";
};

/** The original TeX of a rendered math node, if the renderer kept it. */
const mathTex = (el: Element): string | null => {
  const annotation = el.querySelector('annotation[encoding="application/x-tex"]');
  const tex = annotation?.textContent ?? el.getAttribute("data-original") ?? null;
  return tex ? tex.trim() : null;
};

const isSkipped = (el: Element): boolean =>
  COPY_SKIP.has(el.tagName) || COPY_SKIP_CLASS.some((c) => el.classList.contains(c));

const prefixLines = (text: string, prefix: string): string =>
  text
    .split("\n")
    .map((line) => (line ? prefix + line : prefix.trimEnd()))
    .join("\n");

/** Serialize a cloned selection fragment back to Markdown, restoring the markers
 * (`**`, `` ` ``, `##`, fences, links, lists, math) that rendering dropped — for
 * exactly what was selected, not the whole block. */
function fragmentToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    return childrenMarkdown(node);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }
  const el = node as Element;
  if (isSkipped(el)) {
    return "";
  }

  // Math first — a rendered formula is otherwise a soup of spans.
  if (el.tagName === "MJX-CONTAINER" || el.classList.contains("MathJax")) {
    const tex = mathTex(el);
    const display = el.getAttribute("display") === "true";
    const body = tex ?? el.textContent ?? "";
    return display ? `\n$$${body}$$\n` : `$${body}$`;
  }

  const inner = (): string => childrenMarkdown(el);
  switch (el.tagName) {
    case "STRONG":
    case "B":
      return `**${inner()}**`;
    case "EM":
    case "I":
      return `*${inner()}*`;
    case "DEL":
    case "S":
      return `~~${inner()}~~`;
    case "CODE":
      // Inline code; a code *block* is handled by its <pre> ancestor below.
      return el.closest("pre") ? (el.textContent ?? "") : `\`${el.textContent ?? ""}\``;
    case "PRE": {
      const code = el.querySelector("code") ?? el;
      const text = (code.textContent ?? "").replace(/\n$/, "");
      return `\n\`\`\`${codeLang(code)}\n${text}\n\`\`\`\n`;
    }
    case "A": {
      const href = el.getAttribute("href") ?? "";
      const label = inner();
      return href ? `[${label}](${href})` : label;
    }
    case "H1":
    case "H2":
    case "H3":
    case "H4":
    case "H5":
    case "H6":
      return `\n${"#".repeat(Number(el.tagName[1]))} ${inner()}\n\n`;
    case "BR":
      return "\n";
    case "HR":
      return "\n---\n";
    case "LI":
      return `- ${inner().trim()}\n`;
    case "P":
    case "DIV":
      return `${inner()}\n\n`;
    case "BLOCKQUOTE":
      return `\n${prefixLines(inner().trim(), "> ")}\n\n`;
    case "IMG": {
      const src = el.getAttribute("src") ?? "";
      const alt = el.getAttribute("alt") ?? "";
      return `![${alt}](${src})`;
    }
    default:
      return inner();
  }
}

function childrenMarkdown(node: Node): string {
  let out = "";
  node.childNodes.forEach((child) => {
    out += fragmentToMarkdown(child);
  });
  return out;
}

/** The block wrapper a selection sits inside (heading / code / quote / list),
 * whose markers a cloned fragment loses because the wrapper is outside the
 * selection boundaries. Null when the selection spans whole blocks (which keep
 * their wrappers in the clone) or plain paragraph text. */
function closestCopyWrap(node: Node | null): Element | null {
  let el: Element | null =
    node == null
      ? null
      : node.nodeType === Node.ELEMENT_NODE
        ? (node as Element)
        : node.parentElement;
  while (el) {
    if (el.classList.contains("jp-KuusiAi-blockBody") || el.classList.contains("jp-KuusiAi-log")) {
      return null;
    }
    const tag = el.tagName;
    if (tag === "PRE" || /^H[1-6]$/.test(tag) || tag === "BLOCKQUOTE" || tag === "LI") {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

/** Apply the wrapper's Markdown markers around content selected inside it. */
function wrapCopyContext(ctx: Element, inner: string, rawText: string): string {
  const tag = ctx.tagName;
  if (tag === "PRE") {
    // Inside a code block the text is literal: fence the raw selection, don't
    // run it through the inline serializer (which would add stray backticks).
    const code = ctx.querySelector("code") ?? ctx;
    return `\`\`\`${codeLang(code)}\n${rawText.replace(/\n$/, "")}\n\`\`\``;
  }
  const body = inner.trim();
  if (/^H[1-6]$/.test(tag)) {
    return `${"#".repeat(Number(tag[1]))} ${body}`;
  }
  if (tag === "BLOCKQUOTE") {
    return prefixLines(body, "> ");
  }
  return `- ${body}`; // LI
}

export class KuusiChatWidget extends Widget {
  private readonly _docTracker: ActiveDocTracker;
  // Which ACP backend this chat talks to. Starts from the configured default and
  // can be switched per chat from the toolbar (see switchBackend). Widget-local:
  // switching does not change the global default setting.
  private _agentId: string = getAiDefaults().agent;
  private _defaultsApplied = false;
  private readonly _log: HTMLElement;
  private readonly _statusEl: HTMLElement;
  private readonly _usageEl: HTMLElement;
  private readonly _controlsEl: HTMLElement;
  private readonly _selects = new Map<string, HTMLSelectElement>();
  private readonly _input: HTMLTextAreaElement;
  private _sendBtn!: HTMLButtonElement;
  private _inputBar!: HTMLElement;
  // Workspace files for @-mention autocomplete + drag-drop reference validation.
  private _workspaceFiles: string[] = [];
  private _atMenu: HTMLElement | null = null;
  private _atItems: string[] = [];
  private _atIndex = 0;
  private _atFrom = -1; // caret index of the '@' that opened the menu
  // True while an input-method editor is composing (pinyin/kana/hangul). Enter
  // then confirms a candidate and must not send the prompt. Tracked explicitly
  // because `KeyboardEvent.isComposing` on keydown is unreliable across browsers.
  private _composing = false;
  private readonly _tools = new Map<string, ToolRow>();
  private _part: TextPart | null = null;
  private _activity: ActivityGroup | null = null;
  private _turnActivities: ActivityGroup[] = [];
  private _client: AiSessionClient | null = null;
  private _busy = false;
  private _busyStart = 0;
  private _spinFrame = 0;
  private _timer: number | null = null;
  // Autosave: pack the chat to its .agent periodically so a crash / unclean
  // close loses at most one interval of messages, not the whole session.
  private _autosaveTimer: number | null = null;
  private _dirty = false;
  private readonly _agentPath: string | undefined;
  private readonly _rendermime: IRenderMimeRegistry;

  constructor(options: {
    docTracker: ActiveDocTracker;
    rendermime: IRenderMimeRegistry;
    title?: string;
    agentPath?: string;
  }) {
    super();
    this._docTracker = options.docTracker;
    this._rendermime = options.rendermime;
    this._agentPath = options.agentPath;
    this.addClass("jp-KuusiAi");
    this.title.label = options.title ?? "Kuusi AI";
    this.title.closable = true;

    this._log = document.createElement("div");
    this._log.className = "jp-KuusiAi-log";
    // Copying a selection in the transcript yields the Markdown source of the
    // blocks it touches, not the rendered text.
    this._log.addEventListener("copy", (ev) => this._onCopy(ev));

    this._statusEl = document.createElement("div");
    this._statusEl.className = "jp-KuusiAi-status";

    this._usageEl = document.createElement("div");
    this._usageEl.className = "jp-KuusiAi-usage";

    this._controlsEl = document.createElement("div");
    this._controlsEl.className = "jp-KuusiAi-controls";

    const bar = document.createElement("div");
    bar.className = "jp-KuusiAi-inputBar";
    this._inputBar = bar;
    // Drag a file from the file browser onto the input to reference it (Lumino
    // drag-drop, not native dnd — the file browser uses Lumino's Drag).
    bar.addEventListener("lm-dragenter", (ev) => this._onDragOver(ev));
    bar.addEventListener("lm-dragover", (ev) => this._onDragOver(ev));
    bar.addEventListener("lm-drop", (ev) => this._onDrop(ev));
    this._input = document.createElement("textarea");
    this._input.className = "jp-KuusiAi-input";
    this._input.rows = 2;
    this._updatePlaceholder();
    this._input.addEventListener("keydown", (ev) => this._onKey(ev));
    this._input.addEventListener("input", () => this._onInput());
    this._input.addEventListener("blur", () => {
      // Let a menu click land before closing.
      window.setTimeout(() => this._closeAtMenu(), 150);
    });
    // IME composition guard: Enter during composition confirms a candidate word,
    // it must not send. compositionend may fire just after the Enter keydown, so
    // keep the flag set until the next tick.
    this._input.addEventListener("compositionstart", () => {
      this._composing = true;
    });
    this._input.addEventListener("compositionend", () => {
      window.setTimeout(() => {
        this._composing = false;
      }, 0);
    });
    this._sendBtn = document.createElement("button");
    this._sendBtn.className = "jp-KuusiAi-send";
    this._sendBtn.textContent = "Send";
    this._sendBtn.addEventListener("click", () => this._onSendButton());
    bar.append(this._input, this._sendBtn);

    this.node.append(
      this._log,
      this._statusEl,
      this._usageEl,
      this._controlsEl,
      bar,
    );
  }

  /** Save the conversation to its .agent file (called from the document toolbar). */
  save(): void {
    this._ensureClient().save();
  }

  /** The ACP backend id this chat is currently on (for the toolbar picker). */
  get backend(): string {
    return this._agentId;
  }

  /** Switch this chat to a different ACP backend (from the toolbar picker).
   * Cross-agent session resume is meaningless, so this starts a fresh session:
   * the current client is torn down and the transcript / controls are cleared. */
  switchBackend(id: string): void {
    if (id === this._agentId || !isKnownBackend(id)) {
      return;
    }
    if (this._autosaveTimer !== null) {
      window.clearTimeout(this._autosaveTimer);
      this._autosaveTimer = null;
    }
    this._client?.close();
    this._client = null;
    this._setBusy(false);
    // Reset per-session UI and parse state so nothing from the old agent leaks in.
    this._log.replaceChildren();
    this._controlsEl.replaceChildren();
    this._selects.clear();
    this._usageEl.replaceChildren();
    this._tools.clear();
    this._part = null;
    this._activity = null;
    this._turnActivities = [];
    this._dirty = false;
    this._defaultsApplied = false;
    this._agentId = id;
    this._note(`Switched to ${backendLabel(id)} — new conversation.`, "↻");
    this._ensureClient();
  }

  protected onAfterAttach(): void {
    // Pick up the current Enter-to-send setting each time the chat opens.
    this._updatePlaceholder();
    // Connect on open so a saved .agent's history replays immediately (the agent
    // itself still spawns lazily on the first prompt).
    this._ensureClient();
  }

  dispose(): void {
    this._setBusy(false);
    if (this._autosaveTimer !== null) {
      window.clearTimeout(this._autosaveTimer);
      this._autosaveTimer = null;
    }
    this._client?.close();
    this._client = null;
    super.dispose();
  }

  /** Self-rescheduling autosave: every configured interval, if there is unsaved
   * activity, silently pack the chat to its `.agent`. Re-reads the interval each
   * cycle so a settings change takes effect without reconnecting. */
  private _scheduleAutosave(): void {
    if (this._autosaveTimer !== null) {
      window.clearTimeout(this._autosaveTimer);
    }
    const seconds = getAiDefaults().autosaveInterval;
    this._autosaveTimer = window.setTimeout(() => {
      if (this._dirty && this._client) {
        this._dirty = false;
        this._client.save(true); // silent — no "Saved." note
      }
      this._scheduleAutosave();
    }, Math.max(5, seconds) * 1000);
  }

  /** Reflect the send-mode setting in the input's placeholder hint. */
  private _updatePlaceholder(): void {
    const mod = this._modKeyLabel();
    const send =
      getAiDefaults().sendMode === "enter"
        ? "Enter to send, Shift+Enter for newline"
        : getAiDefaults().sendMode === "modEnter"
          ? `${mod}+Enter to send`
          : "click Send to send";
    this._input.placeholder = `Ask Claude…  (${send}, @ to reference a file)`;
  }

  private _modKeyLabel(): string {
    const platform =
      typeof navigator !== "undefined"
        ? `${navigator.platform}${navigator.userAgent}`
        : "";
    return /Mac|iPhone|iPad/i.test(platform) ? "⌘" : "Ctrl";
  }

  // --- input ------------------------------------------------------------- //
  private _onKey(ev: KeyboardEvent): void {
    // While the @-mention menu is open it owns the arrow / enter / tab / esc keys.
    if (this._atMenu) {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        this._moveAtSel(1);
        return;
      }
      if (ev.key === "ArrowUp") {
        ev.preventDefault();
        this._moveAtSel(-1);
        return;
      }
      if (ev.key === "Enter" || ev.key === "Tab") {
        ev.preventDefault();
        this._applyAt(this._atItems[this._atIndex]);
        return;
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        this._closeAtMenu();
        return;
      }
    }
    // Esc interrupts the running turn (matches the terminal's "esc to interrupt").
    if (ev.key === "Escape" && this._busy) {
      ev.preventDefault();
      this._stop();
      return;
    }
    if (ev.key !== "Enter") {
      return;
    }
    // How Enter sends is a setting: plain Enter, Cmd/Ctrl+Enter, or never (the
    // Send button only). When this keystroke isn't the configured one, let it do
    // its default — insert a newline.
    const mode = getAiDefaults().sendMode;
    const mod = ev.metaKey || ev.ctrlKey;
    const shouldSend =
      mode === "enter"
        ? !ev.shiftKey && !mod
        : mode === "modEnter"
          ? mod
          : false;
    if (!shouldSend) {
      return;
    }
    // Don't send while an IME is composing — Enter is confirming a candidate.
    // keyCode 229 is the legacy "composition in progress" signal some IMEs still
    // send; isComposing is the modern one; _composing is our own fallback.
    if (ev.isComposing || ev.keyCode === 229 || this._composing) {
      return;
    }
    ev.preventDefault();
    this._send();
  }

  /** The one button is Send when idle and Stop while a turn runs. */
  private _onSendButton(): void {
    if (this._busy) {
      this._stop();
    } else {
      this._send();
    }
  }

  /** Interrupt the running turn. Already-finished tool calls stay; the agent
   * stops where it is and the chat is ready for the next prompt. */
  private _stop(): void {
    if (!this._busy) {
      return;
    }
    this._client?.cancel();
    this._endTurn();
    this._note("Stopped.", "⊘");
    // The agent answers a cancel with a `done`/`error` event, which clears busy;
    // clear it now too so the UI never hangs on "Working…" if none arrives.
    this._setBusy(false);
  }

  private _send(): void {
    const text = this._input.value.trim();
    if (!text) {
      return;
    }
    this._closeAtMenu();
    const refs = this._collectRefs(text);
    this._input.value = "";
    // Start a fresh turn: previous activities stay on screen (already finalized),
    // but a new turn gets its own group list and tool-row map.
    this._part = null;
    this._activity = null;
    this._turnActivities = [];
    // Tool-call ids are unique per session, but dropping last turn's rows keeps a
    // stray late event from rewriting a line far up the transcript.
    this._tools.clear();
    this._appendUser(text);
    this._dirty = true; // new user message to persist
    this._setBusy(true);
    this._ensureClient().prompt(text, refs);
  }

  /** Workspace files referenced as `@path` in the text, so they're attached as
   * resource links. Only tokens that match a real workspace file are sent. */
  private _collectRefs(text: string): string[] {
    if (this._workspaceFiles.length === 0) {
      return [];
    }
    const known = new Set(this._workspaceFiles);
    const refs: string[] = [];
    const seen = new Set<string>();
    const re = /(?:^|\s)@(\S+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      let token = m[1];
      // Trim trailing punctuation that is likely sentence, not path.
      token = token.replace(/[),.;:!?]+$/u, "");
      if (known.has(token) && !seen.has(token)) {
        seen.add(token);
        refs.push(token);
      }
    }
    return refs;
  }

  // --- drag-drop from the file browser ----------------------------------- //
  private _onDragOver(ev: Event): void {
    const e = ev as LuminoDragEvent;
    if (!e.mimeData || !e.mimeData.hasData(CONTENTS_MIME)) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    // Accept the drop; we only read the paths, we never move the files.
    e.dropAction = e.proposedAction;
    this._inputBar.classList.add("jp-mod-dropTarget");
  }

  private _onDrop(ev: Event): void {
    const e = ev as LuminoDragEvent;
    this._inputBar.classList.remove("jp-mod-dropTarget");
    if (!e.mimeData || !e.mimeData.hasData(CONTENTS_MIME)) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    const raw = e.mimeData.getData(CONTENTS_MIME);
    const paths = Array.isArray(raw) ? raw.map(String) : [String(raw)];
    const tokens = paths
      .map((p) => p.replace(/^\/+/, ""))
      .filter((p) => p)
      .map((p) => `@${p}`);
    if (tokens.length > 0) {
      this._closeAtMenu();
      this._insertAtCursor(`${tokens.join(" ")} `);
      this._input.focus();
    }
  }

  // --- @-mention autocomplete -------------------------------------------- //
  private _onInput(): void {
    const value = this._input.value;
    const caret = this._input.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    // A mention in progress: '@' at start or after whitespace, then non-space.
    const m = /(?:^|\s)@([^\s@]*)$/.exec(before);
    if (!m) {
      this._closeAtMenu();
      return;
    }
    this._atFrom = caret - m[1].length - 1; // index of the '@'
    this._openAtMenu(m[1]);
  }

  private _openAtMenu(query: string): void {
    const q = query.toLowerCase();
    const matches = this._workspaceFiles
      .filter((p) => p.toLowerCase().includes(q))
      .slice(0, 8);
    if (matches.length === 0) {
      this._closeAtMenu();
      return;
    }
    this._atItems = matches;
    this._atIndex = 0;
    if (!this._atMenu) {
      this._atMenu = document.createElement("div");
      this._atMenu.className = "jp-KuusiAi-atMenu";
      this._inputBar.append(this._atMenu);
    }
    this._renderAtMenu();
  }

  private _renderAtMenu(): void {
    const menu = this._atMenu;
    if (!menu) {
      return;
    }
    menu.replaceChildren(
      ...this._atItems.map((path, i) => {
        const item = document.createElement("div");
        item.className = "jp-KuusiAi-atItem";
        if (i === this._atIndex) {
          item.classList.add("jp-mod-active");
        }
        item.textContent = path;
        // mousedown (not click) so it fires before the textarea blur closes us.
        item.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          this._applyAt(path);
        });
        return item;
      }),
    );
  }

  private _moveAtSel(delta: number): void {
    if (this._atItems.length === 0) {
      return;
    }
    const n = this._atItems.length;
    this._atIndex = (this._atIndex + delta + n) % n;
    this._renderAtMenu();
  }

  private _applyAt(path: string | undefined): void {
    if (!path || this._atFrom < 0) {
      this._closeAtMenu();
      return;
    }
    const value = this._input.value;
    const caret = this._input.selectionStart ?? value.length;
    const next = `${value.slice(0, this._atFrom)}@${path} ${value.slice(caret)}`;
    this._input.value = next;
    const pos = this._atFrom + path.length + 2; // past "@path "
    this._input.setSelectionRange(pos, pos);
    this._closeAtMenu();
    this._input.focus();
  }

  private _closeAtMenu(): void {
    this._atMenu?.remove();
    this._atMenu = null;
    this._atItems = [];
    this._atFrom = -1;
  }

  private _insertAtCursor(text: string): void {
    const value = this._input.value;
    const start = this._input.selectionStart ?? value.length;
    const end = this._input.selectionEnd ?? start;
    // Avoid gluing the token to a preceding non-space character.
    const sep = start > 0 && !/\s/.test(value[start - 1]) ? " " : "";
    this._input.value = value.slice(0, start) + sep + text + value.slice(end);
    const pos = start + sep.length + text.length;
    this._input.setSelectionRange(pos, pos);
  }

  private _ensureClient(): AiSessionClient {
    if (!this._client) {
      const settings = ServerConnection.makeSettings();
      let url = URLExt.join(settings.wsUrl, "kuusi-ai", "session");
      const params: string[] = [];
      if (settings.token) {
        params.push(`token=${encodeURIComponent(settings.token)}`);
      }
      if (this._agentPath) {
        params.push(`agent=${encodeURIComponent(this._agentPath)}`);
      }
      params.push(`agent_id=${encodeURIComponent(this._agentId)}`);
      if (params.length > 0) {
        url += `?${params.join("&")}`;
      }
      this._client = new AiSessionClient(url, (e) => this._onEvent(e));
      this._client.connect();
      // Prime the file list for @-mention autocomplete and drag-drop validation.
      this._client.listWorkspace();
      this._scheduleAutosave();
    }
    return this._client;
  }

  // --- events ------------------------------------------------------------ //
  private _onEvent(event: AiEvent): void {
    switch (event.type) {
      case "text":
        this._appendText(String(event.text ?? ""));
        break;
      case "thought":
        this._appendThought(String(event.text ?? ""));
        break;
      case "usage":
        this._setUsage(event);
        break;
      case "config":
        this._renderControls(event.config_options);
        this._applyDefaultMode();
        break;
      case "history":
        this._renderHistory(event.messages);
        break;
      case "saved":
        if (!event.silent) {
          this._note("Saved.", "✓");
        }
        break;
      case "workspace_files":
        this._workspaceFiles = Array.isArray(event.files)
          ? (event.files as unknown[]).map(String)
          : [];
        break;
      case "mode": {
        const select = this._selects.get("mode");
        if (select && typeof event.current_mode_id === "string") {
          select.value = event.current_mode_id;
        }
        break;
      }
      case "tool_call":
        this._renderToolCall(event);
        break;
      case "permission_request":
        this._renderPermission(event);
        break;
      case "done":
        this._endTurn();
        this._dirty = true; // a completed reply to persist
        this._setBusy(false);
        break;
      case "error":
        this._endTurn();
        this._setBusy(false);
        this._note(String(event.message ?? "error"), "✗", true);
        break;
      // "session" needs no DOM change
      default:
        break;
    }
    this._scroll();
  }

  // --- transcript -------------------------------------------------------- //
  private _appendUser(text: string): void {
    const el = document.createElement("div");
    el.className = "jp-KuusiAi-msg jp-KuusiAi-user";
    el.textContent = text;
    this._log.append(el);
    this._scroll(true);
  }

  // --- activity group (thinking + tool calls) ---------------------------- //
  /** The open activity group for this run of activities, creating one if needed. */
  private _ensureActivity(): ActivityGroup {
    if (this._activity) {
      return this._activity;
    }
    const el = document.createElement("details");
    el.className = "jp-KuusiAi-activity";
    el.open = true;
    const summary = document.createElement("summary");
    summary.className = "jp-KuusiAi-activityHead";
    const label = document.createElement("span");
    label.className = "jp-KuusiAi-activityLabel";
    label.textContent = "Working…";
    summary.append(label);
    const body = document.createElement("div");
    body.className = "jp-KuusiAi-activityBody";
    el.append(summary, body);
    this._log.append(el);
    const group: ActivityGroup = {
      el,
      label,
      body,
      toolCount: 0,
      thoughtBody: null,
      thoughtText: "",
    };
    this._activity = group;
    this._turnActivities.push(group);
    return group;
  }

  /** A prose answer breaks the activity run: the next activity opens a new group. */
  private _closeActivity(): void {
    if (this._activity) {
      this._finalizeGroupLabel(this._activity);
      this._activity = null;
    }
  }

  private _finalizeGroupLabel(group: ActivityGroup): void {
    group.thoughtBody = null;
    group.label.textContent =
      group.toolCount > 0
        ? `Worked · ${group.toolCount} ${group.toolCount === 1 ? "step" : "steps"}`
        : "Thought";
  }

  /** End the turn: finalize every activity group's summary and, unless the
   * setting keeps them expanded, collapse them to that one-line summary. */
  private _endTurn(): void {
    this._closeActivity();
    this._part = null;
    const collapse = getAiDefaults().activityCollapse !== "expanded";
    for (const group of this._turnActivities) {
      this._finalizeGroupLabel(group);
      if (collapse) {
        group.el.open = false;
      }
    }
  }

  private _appendThought(delta: string): void {
    this._part = null; // a thought interrupts the prose answer
    const group = this._ensureActivity();
    if (!group.thoughtBody) {
      const tb = document.createElement("div");
      tb.className = "jp-KuusiAi-thought";
      group.body.append(tb);
      group.thoughtBody = tb;
      group.thoughtText = "";
    }
    group.thoughtText += delta;
    group.thoughtBody.textContent = group.thoughtText;
  }

  private _appendText(delta: string): void {
    let part = this._part;
    if (!part) {
      this._closeActivity(); // the answer starts after this run of activities
      part = this._newTextPart();
      this._part = part;
    }
    part.stream.append(delta);
    this._renderTextPart(part);
  }

  private _newTextPart(): TextPart {
    const el = document.createElement("div");
    el.className = "jp-KuusiAi-msg jp-KuusiAi-assistant";
    this._log.append(el);
    return { kind: "text", el, stream: new StreamingBlocks(), blocks: [] };
  }

  /**
   * Re-render only what changed. Blocks the stream has moved past keep their
   * DOM; the tail block (still growing) is repainted in place. Replacing every
   * block on every delta made the pane flicker and cost O(n²) renders per turn.
   */
  private _renderTextPart(part: TextPart): void {
    const blocks = part.stream.blocks;
    // A reparse can merge the tail (a fence that just closed swallows the lines
    // above it), so drop any rows the new parse no longer has.
    while (part.blocks.length > blocks.length) {
      part.blocks.pop()?.wrap.remove();
    }
    for (let i = 0; i < blocks.length; i += 1) {
      const block = blocks[i];
      const rendered = part.blocks[i];
      if (!rendered) {
        part.blocks[i] = this._appendBlock(part.el, block);
      } else if (rendered.raw !== block.raw) {
        rendered.raw = block.raw;
        rendered.wrap.className = `jp-KuusiAi-block jp-KuusiAi-block-${block.type}`;
        this._paintBlock(rendered, block.raw);
      }
    }
  }

  private _appendBlock(host: HTMLElement, block: Block): RenderedBlock {
    const wrap = document.createElement("div");
    wrap.className = `jp-KuusiAi-block jp-KuusiAi-block-${block.type}`;

    const insert = document.createElement("button");
    insert.className = "jp-KuusiAi-insert";
    insert.textContent = "+";
    insert.title = INSERT_TITLE;

    const body = document.createElement("div");
    body.className = "jp-KuusiAi-blockBody";

    wrap.append(insert, body);
    host.append(wrap);

    const rendered: RenderedBlock = { raw: block.raw, wrap, body, seq: 0 };
    // Read `rendered.raw` at click time: a streaming block's source keeps growing.
    insert.addEventListener("click", () => this._insertBlock(rendered.raw, insert));
    this._paintBlock(rendered, block.raw);
    return rendered;
  }

  private _paintBlock(rendered: RenderedBlock, markdown: string): void {
    const seq = rendered.seq + 1;
    rendered.seq = seq;
    void this._renderBlockBody(rendered, markdown, seq);
  }

  /** Render a block's Markdown (incl. $…$ / $$…$$ math) via JupyterLab's
   * rendermime markdown renderer (MathJax), matching how notebooks render. */
  private async _renderBlockBody(
    rendered: RenderedBlock,
    markdown: string,
    seq: number,
  ): Promise<void> {
    try {
      const renderer = this._rendermime.createRenderer(MARKDOWN_MIME);
      const model = this._rendermime.createModel({ data: { [MARKDOWN_MIME]: markdown } });
      await renderer.renderModel(model);
      if (rendered.seq !== seq) {
        renderer.dispose(); // a newer delta already repainted this block
        return;
      }
      // The renderer widget is never attached, so trigger math typesetting manually.
      MessageLoop.sendMessage(renderer, Widget.Msg.AfterAttach);
      rendered.body.replaceChildren(renderer.node);
    } catch {
      if (rendered.seq === seq) {
        rendered.body.textContent = markdown; // never break the chat on a render error
      }
    }
  }

  private _insertBlock(raw: string, button: HTMLButtonElement): void {
    const target = this._docTracker.insert(raw);
    if (target) {
      button.textContent = "✓";
      window.setTimeout(() => {
        button.textContent = "+";
      }, 800);
    } else {
      button.title = "Open a Notebook or Markdown file first";
      button.textContent = "!";
      window.setTimeout(() => {
        button.textContent = "+";
        button.title = INSERT_TITLE;
      }, 1500);
    }
  }

  /**
   * Copy the Markdown *source* of the selected transcript, not the rendered
   * text. Each assistant block carries its source (`dataset.md`); a user message
   * or a thought is already plain text. The source of every unit the selection
   * touches, in order, is put on the clipboard. Collapsed to the browser default
   * when the selection touches nothing we have source for.
   */
  private _onCopy(ev: ClipboardEvent): void {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return;
    }
    // Serialize exactly the selected fragment back to Markdown — only what's
    // selected, with its formatting markers restored (** , ` , ## , fences …).
    const range = sel.getRangeAt(0);
    const ctx = closestCopyWrap(range.commonAncestorContainer);
    let md: string;
    if (ctx) {
      // Selection sits inside one block whose wrapper the clone drops — rebuild it.
      md = wrapCopyContext(ctx, fragmentToMarkdown(range.cloneContents()), range.toString());
    } else {
      md = fragmentToMarkdown(range.cloneContents());
    }
    md = md.replace(/\n{3,}/g, "\n\n").trim();
    if (!md) {
      return; // nothing meaningful — let the browser copy as usual
    }
    ev.preventDefault();
    ev.clipboardData?.setData("text/plain", md);
  }

  // --- tool calls -------------------------------------------------------- //
  /** One line per tool call, updated in place as `start` / `progress` arrive. */
  private _renderToolCall(event: AiEvent): void {
    const id = String(event.tool_call_id ?? "");
    const status = String(event.status ?? "");
    const kind = String(event.kind ?? "");
    let row = id ? this._tools.get(id) : undefined;

    if (!row) {
      // A tool call is an activity: put it in the current group (ending any
      // thought stream), and what follows starts a fresh text part.
      this._part = null;
      const group = this._ensureActivity();
      group.thoughtBody = null;
      group.toolCount += 1;
      row = this._newToolRow(group.body);
      if (id) {
        this._tools.set(id, row);
      }
    }

    // Only `start` is required to carry a title: a later `progress` without one
    // must not blank out the name already on screen.
    const title = typeof event.title === "string" ? event.title.trim() : "";
    if (title) {
      row.title.textContent = title;
    } else if (!row.title.textContent) {
      row.title.textContent = "tool";
    }
    row.el.dataset.status = status;

    // A finished call says so with its marker colour; no `⎿` line needed.
    const detail =
      status === "completed"
        ? ""
        : [kind, TOOL_STATUS[status] ?? status].filter(Boolean).join(" · ");
    row.detail.textContent = detail;
    row.detail.hidden = !detail;
  }

  private _newToolRow(host: HTMLElement): ToolRow {
    const el = document.createElement("div");
    el.className = "jp-KuusiAi-tool";
    const title = document.createElement("div");
    title.className = "jp-KuusiAi-toolTitle";
    const detail = document.createElement("div");
    detail.className = "jp-KuusiAi-toolDetail";
    detail.hidden = true;
    el.append(title, detail);
    host.append(el);
    return { el, title, detail };
  }

  private _renderPermission(event: AiEvent): void {
    const el = document.createElement("div");
    el.className = "jp-KuusiAi-permission";
    const label = document.createElement("div");
    label.className = "jp-KuusiAi-permLabel";
    label.textContent = `Allow: ${String(event.title ?? "action")}?`;
    el.append(label);

    const toolCallId = String(event.tool_call_id ?? "");
    const options = Array.isArray(event.options) ? (event.options as Array<Record<string, unknown>>) : [];

    const list = document.createElement("div");
    list.className = "jp-KuusiAi-permOptions";
    el.append(list);

    const choose = (optionId: string): void => {
      this._client?.resolvePermission(toolCallId, optionId);
      el.remove();
    };

    const optionIds: string[] = [];
    options.forEach((opt, i) => {
      optionIds.push(String(opt.option_id));
      const btn = document.createElement("button");
      btn.className = "jp-KuusiAi-permOption";
      // kind drives the colour (allow vs reject, once vs always); see ai.css.
      btn.dataset.kind = String(opt.kind ?? "");
      const num = document.createElement("span");
      num.className = "jp-KuusiAi-permNum";
      num.textContent = i < 9 ? String(i + 1) : "";
      const name = document.createElement("span");
      name.className = "jp-KuusiAi-permOptName";
      name.textContent = String(opt.name ?? opt.option_id ?? "option");
      btn.append(num, name);
      btn.addEventListener("click", () => choose(String(opt.option_id)));
      list.append(btn);
    });

    // Number keys 1–9 pick an option, matching the terminal's muscle memory.
    el.tabIndex = 0;
    el.addEventListener("keydown", (ev) => {
      const n = Number(ev.key);
      if (Number.isInteger(n) && n >= 1 && n <= optionIds.length) {
        ev.preventDefault();
        choose(optionIds[n - 1]);
      }
    });

    this._log.append(el);
    el.focus();
  }

  private _renderHistory(raw: unknown): void {
    const messages = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
    for (const m of messages) {
      const role = String(m.role ?? "");
      const content = (m.content ?? {}) as Record<string, unknown>;
      const text = String(content.text ?? "");
      const thinking = String(content.thinking ?? "");
      if (!text && !thinking) {
        continue;
      }
      if (role === "user") {
        this._appendUser(text);
        continue;
      }
      if (role !== "assistant") {
        continue;
      }
      if (thinking.trim()) {
        const group = this._ensureActivity();
        const tb = document.createElement("div");
        tb.className = "jp-KuusiAi-thought";
        tb.textContent = thinking;
        group.body.append(tb);
        this._finalizeGroupLabel(group);
        group.el.open = false; // replayed history is collapsed
        this._activity = null;
      }
      if (text) {
        const part = this._newTextPart();
        this._part = null;
        for (const block of parseAIBlocks(text)) {
          part.blocks.push(this._appendBlock(part.el, block));
        }
      }
    }
    this._scroll(true);
  }

  private _renderControls(raw: unknown): void {
    const options = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
    this._controlsEl.replaceChildren();
    this._selects.clear();
    for (const opt of options) {
      const id = String(opt.id ?? "");
      const choices = Array.isArray(opt.options)
        ? (opt.options as Array<Record<string, unknown>>)
        : [];
      if (!id || choices.length === 0) {
        continue;
      }
      const wrap = document.createElement("label");
      wrap.className = "jp-KuusiAi-control";
      wrap.textContent = `${String(opt.name ?? id)}: `;

      const select = document.createElement("select");
      for (const choice of choices) {
        const o = document.createElement("option");
        o.value = String(choice.value ?? "");
        o.textContent = String(choice.name ?? choice.value ?? "");
        if (choice.description) {
          o.title = String(choice.description);
        }
        select.append(o);
      }
      if (typeof opt.current_value === "string") {
        select.value = opt.current_value;
      }
      select.addEventListener("change", () => {
        this._client?.setConfigOption(id, select.value);
      });

      wrap.append(select);
      this._controlsEl.append(wrap);
      this._selects.set(id, select);
    }
  }

  /** Set the mode select to the user's default once, on the first config event. */
  private _applyDefaultMode(): void {
    if (this._defaultsApplied) {
      return;
    }
    this._defaultsApplied = true;
    const mode = getAiDefaults().mode;
    const select = this._selects.get("mode");
    if (!mode || !select) {
      return;
    }
    // Only apply a mode the agent actually advertises — the default-mode setting's
    // ids are Claude's (default/plan/acceptEdits/…); another backend (e.g. Cursor)
    // advertises different ones, so pushing a foreign id would be rejected.
    const known = Array.from(select.options).some((o) => o.value === mode);
    if (known && select.value !== mode) {
      select.value = mode;
      this._client?.setConfigOption("mode", mode);
    }
  }

  private _setUsage(event: AiEvent): void {
    const used = typeof event.used === "number" ? event.used : undefined;
    const size = typeof event.size === "number" ? event.size : undefined;
    const cost = (event.cost ?? undefined) as UsageCost | undefined;
    const text = formatUsage(used, size, cost);
    this._usageEl.textContent = text;
    this.title.caption = text;
  }

  // --- status line ------------------------------------------------------- //
  /** A spinner + elapsed time that rewrites one line, the way a terminal does. */
  private _setBusy(on: boolean): void {
    if (on === this._busy) {
      return;
    }
    this._busy = on;
    this.node.classList.toggle("jp-mod-busy", on);
    // The single button becomes Stop while a turn runs, Send when idle.
    this._sendBtn.textContent = on ? "Stop" : "Send";
    this._sendBtn.classList.toggle("jp-mod-stop", on);
    if (this._timer !== null) {
      window.clearInterval(this._timer);
      this._timer = null;
    }
    if (!on) {
      this._statusEl.textContent = "";
      return;
    }
    this._busyStart = Date.now();
    this._spinFrame = 0;
    this._tick();
    this._timer = window.setInterval(() => this._tick(), SPIN_MS);
  }

  private _tick(): void {
    const glyph = SPIN_FRAMES[this._spinFrame % SPIN_FRAMES.length];
    this._spinFrame += 1;
    const seconds = Math.floor((Date.now() - this._busyStart) / 1000);
    this._statusEl.textContent = `${glyph} Working… (${seconds}s · esc to stop)`;
  }

  private _note(text: string, mark = "·", isError = false): void {
    const el = document.createElement("div");
    el.className = isError ? "jp-KuusiAi-note jp-mod-error" : "jp-KuusiAi-note";
    el.dataset.mark = mark;
    el.textContent = text;
    this._log.append(el);
  }

  /** Follow the stream only while the user is already at the bottom. */
  private _scroll(force = false): void {
    const log = this._log;
    const distance = log.scrollHeight - log.scrollTop - log.clientHeight;
    if (force || distance < FOLLOW_SLACK) {
      log.scrollTop = log.scrollHeight;
    }
  }
}
