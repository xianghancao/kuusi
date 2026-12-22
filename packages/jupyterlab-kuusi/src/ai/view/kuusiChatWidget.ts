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

import {
  AGENT_STATE_LABEL,
  markAgentVerified,
  readVerifiedAgents,
  resolveAgentState,
  type AgentInstallInfo,
  type AgentState,
} from "../agentStatus";
import {
  buildBars,
  buildCalendar,
  countByDay,
} from "./promptActivity";
import { Widget } from "@lumino/widgets";
import { Message, MessageLoop } from "@lumino/messaging";
import { ServerConnection } from "@jupyterlab/services";
import { URLExt } from "@jupyterlab/coreutils";
import type { IRenderMimeRegistry } from "@jupyterlab/rendermime";

import { contextUsage } from "../core/formatUsage";
import { QUICK_ACTIONS } from "../core/quickActions";
import { AiSessionClient, type AiEvent } from "../core/aiSessionClient";
import { StreamingBlocks } from "../core/streamingBlocks";
import { parseAIBlocks, type Block } from "../core/parseAIBlocks";
import { ActiveDocTracker } from "./blockInsert";
import { getAiDefaults } from "../aiDefaults";
import { AI_BACKENDS, backendIcon, backendLabel, isKnownBackend } from "../aiBackends";
import { fixCjkEmphasis } from "../core/cjkEmphasis";

const MARKDOWN_MIME = "text/markdown";

/** What `GET kuusi-ai/manifest` reports for a `.agent` file, before the chat
 * websocket ever connects (see `KuusiAiManifestHandler`, Python side). */
type ManifestDefaults = { agentId?: string; model?: string };

/** Give the pre-connect manifest peek this long to answer before falling back
 * to the global defaults — generous enough for a local Jupyter server, short
 * enough that a missing/slow route never meaningfully delays opening a chat. */
const MANIFEST_PEEK_TIMEOUT_MS = 200;

// The MIME the JupyterLab file browser puts on a Lumino drag: an array of the
// dragged items' paths. (Private in @jupyterlab/filebrowser, so inlined here.)
const CONTENTS_MIME = "application/x-jupyter-icontents";
/** Notebook cell drag (from `@jupyterlab/notebook`); also carries `text/plain`. */
const JUPYTER_CELL_MIME = "application/vnd.jupyter.cells";

/** Minimal shape of a Lumino drag event — we only read the mime data and set the
 * drop action, so we avoid a hard dependency on @lumino/dragdrop's types. */
interface LuminoDragEvent extends Event {
  mimeData: { hasData(mime: string): boolean; getData(mime: string): unknown };
  dropAction: string;
  proposedAction: string;
}

/** A snippet dropped onto the input (cell / selection). Preview shows at most
 * three lines; the full `body` is what gets sent with the prompt. */
type PromptAttachment = {
  id: string;
  /** Workspace path for auto-@; empty when the source document is unknown. */
  path: string;
  body: string;
  kind: "cell" | "selection" | "text";
};

/** A fully-composed prompt (attachments already flattened into `text`) waiting
 * for its turn — queue mode (`AiDefaults.queueMode`) holds these instead of
 * sending while the agent is busy or another one is already waiting, and the
 * Hold switch (`_queueHold`) holds them regardless of busy state. `queuedAt`
 * (epoch ms) is display-only, for the relative age label. */
type QueuedPrompt = {
  id: string;
  text: string;
  refs: string[];
  queuedAt: number;
};

/** Relative age label for a queued item's right-hand side: `<1m`, `<5m`,
 * `<15m`, `<30m`, `<45m`, `<1h`, `<5h`, `<1d`, then day buckets up to a week,
 * then an absolute short date. */
const formatQueueAge = (queuedAt: number, now: number = Date.now()): string => {
  const minutes = Math.max(0, now - queuedAt) / 60_000;
  if (minutes < 1) {
    return "<1m";
  }
  if (minutes < 5) {
    return "<5m";
  }
  if (minutes < 15) {
    return "<15m";
  }
  if (minutes < 30) {
    return "<30m";
  }
  if (minutes < 45) {
    return "<45m";
  }
  const hours = minutes / 60;
  if (hours < 1) {
    return "<1h";
  }
  if (hours < 5) {
    return "<5h";
  }
  if (hours < 24) {
    return "<1d";
  }
  const days = Math.ceil(hours / 24);
  if (days < 7) {
    return `<${days}d`;
  }
  return new Date(queuedAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
};

const PREVIEW_LINES = 3;

const previewAttachmentBody = (body: string): string => {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  if (lines.length <= PREVIEW_LINES) {
    return lines.join("\n");
  }
  return `${lines.slice(0, PREVIEW_LINES).join("\n")}\n…`;
};

/** Matches a ``` fenced block (optionally with a language tag right after the
 * opening fence, Markdown-style) — what `_formatAttachmentsForPrompt` wraps a
 * dropped cell/selection's full body in, and what a user might type by hand. */
const FENCE_RE = /```([^\n`]*)\n([\s\S]*?)```/g;

/** Render a sent user message into `container`: each ``` fenced block longer
 * than `PREVIEW_LINES` collapses behind a <details> showing a 3-line preview
 * (click to see the rest), so dropping a long notebook cell into the chat
 * doesn't dominate the transcript. A short block still gets the same card
 * look, just without the fold. Plain text in between is left as-is — the
 * message element's own `white-space: pre-wrap` keeps its line breaks. */
const renderUserMessageBody = (container: HTMLElement, text: string): void => {
  let lastIndex = 0;
  FENCE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FENCE_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.append(text.slice(lastIndex, match.index));
    }
    const body = match[2].replace(/\n$/, "");
    const lines = body.replace(/\r\n/g, "\n").split("\n");

    const full = document.createElement("pre");
    full.className = "jp-KuusiAi-userCodeBody";
    full.textContent = body;

    if (lines.length > PREVIEW_LINES) {
      const details = document.createElement("details");
      details.className = "jp-KuusiAi-userCode";
      const summary = document.createElement("summary");
      summary.className = "jp-KuusiAi-userCodeSummary";
      const preview = document.createElement("pre");
      preview.className = "jp-KuusiAi-userCodePreview";
      preview.textContent = previewAttachmentBody(body);
      summary.append(preview);
      details.append(summary, full);
      container.append(details);
    } else {
      const card = document.createElement("div");
      card.className = "jp-KuusiAi-userCode";
      card.append(full);
      container.append(card);
    }
    lastIndex = FENCE_RE.lastIndex;
  }
  if (lastIndex < text.length) {
    container.append(text.slice(lastIndex));
  }
};

/** Spinner frames and cadence of the status line under the transcript. */
const SPIN_FRAMES = ["·", "✢", "✳", "∗", "✻", "✽"];
const SPIN_MS = 140;

/** Toolbar connect control: idle → Connect, connecting → Connecting…, connected → Connected. */
type AgentConnectionState = "idle" | "connecting" | "connected";

/** Give up on Connecting… if the server never answers (missing route / hung ACP). */
const CONNECT_TIMEOUT_MS = 20000;

/** How far from the bottom still counts as "following the stream" (px). */
const FOLLOW_SLACK = 60;

const INSERT_TITLE = "Insert this block into the active document";
const COPY_TITLE = "Copy this block as Markdown";
const SOURCE_TITLE = "Show Markdown source";
const SOURCE_TITLE_ON = "Show rendered Markdown";

/** Remember whether the session drawer above the input is expanded. */
const DRAWER_EXPANDED_KEY = "kuusi-ai-drawer-expanded";
/** Which drawer sections are collapsed (body hidden). */
const DRAWER_COLLAPSED_KEY = "kuusi-ai-drawer-collapsed";
/** Remember whether the Queue card above the input is expanded. */
const QUEUE_CARD_EXPANDED_KEY = "kuusi-ai-queue-card-expanded";

/** Activity section: what the agent did, or when the user prompted it. */
type ActivityTab = "agent" | "user";
type UserActivityView = "calendar" | "bars";

const ACTIVITY_TAB_KEY = "kuusi-ai-activity-tab";
const USER_ACTIVITY_VIEW_KEY = "kuusi-ai-user-activity-view";
/** Calendar width in weeks, bar chart width in days — what fits the drawer. */
const CALENDAR_WEEKS = 18;
const BAR_DAYS = 14;

const readChoice = <T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return allowed.includes(raw as T) ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeChoice = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // private mode / blocked storage — ignore
  }
};

type DrawerSectionId = "session" | "actions" | "skills" | "apps" | "activity";

/** Config ids shown on the Ready bar (right of status). */
/** How close (px) to the queue's edge a dragged row starts scrolling it. */
const QUEUE_SCROLL_EDGE = 20;
/** From here up the context percentage is shown in the warning colour. */
const CONTEXT_WARN_PERCENT = 80;
const DRAWER_META_IDS = ["mode", "model", "effort"] as const;

const DEFAULT_DRAWER_COLLAPSED: Record<DrawerSectionId, boolean> = {
  session: false,
  actions: false,
  skills: false,
  apps: false,
  activity: false,
};

const DRAWER_SECTION_LABEL: Record<DrawerSectionId, string> = {
  session: "Session",
  actions: "Actions",
  skills: "Skills",
  apps: "Apps",
  activity: "Activity",
};

/** Normalize an ACP command name to `/skill` form for the button + insert. */
const skillSlashName = (raw: string): string => {
  const name = raw.trim();
  if (!name) {
    return "";
  }
  return name.startsWith("/") ? name : `/${name}`;
};

const readDrawerExpanded = (): boolean => {
  try {
    return window.localStorage.getItem(DRAWER_EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
};

const writeDrawerExpanded = (expanded: boolean): void => {
  try {
    window.localStorage.setItem(DRAWER_EXPANDED_KEY, expanded ? "1" : "0");
  } catch {
    // private mode / blocked storage — ignore
  }
};

const readQueueCardExpanded = (): boolean => {
  try {
    return window.localStorage.getItem(QUEUE_CARD_EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
};

const writeQueueCardExpanded = (expanded: boolean): void => {
  try {
    window.localStorage.setItem(QUEUE_CARD_EXPANDED_KEY, expanded ? "1" : "0");
  } catch {
    // private mode / blocked storage — ignore
  }
};

const readDrawerCollapsed = (): Record<DrawerSectionId, boolean> => {
  try {
    const raw = window.localStorage.getItem(DRAWER_COLLAPSED_KEY);
    if (!raw) {
      return { ...DEFAULT_DRAWER_COLLAPSED };
    }
    const parsed = JSON.parse(raw) as Partial<Record<DrawerSectionId, boolean>>;
    return {
      session: parsed.session === true,
      actions: parsed.actions === true,
      skills: parsed.skills === true,
      apps: parsed.apps === true,
      activity: parsed.activity === true,
    };
  } catch {
    return { ...DEFAULT_DRAWER_COLLAPSED };
  }
};

const writeDrawerCollapsed = (
  collapsed: Record<DrawerSectionId, boolean>,
): void => {
  try {
    window.localStorage.setItem(DRAWER_COLLAPSED_KEY, JSON.stringify(collapsed));
  } catch {
    // private mode / blocked storage — ignore
  }
};

/** A block already on screen. `raw` is the current source (the [+] payload) and
 * `seq` discards async renders that a newer delta has superseded. */
interface RenderedBlock {
  raw: string;
  wrap: HTMLElement;
  body: HTMLElement;
  seq: number;
  /** When true, `body` shows the Markdown source instead of the rendered HTML. */
  showingSource: boolean;
  sourceBtn: HTMLButtonElement;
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
  "jp-KuusiAi-blockBtn",
  "jp-KuusiAi-blockActions",
  "jp-KuusiAi-activityHead",
  "jp-KuusiAi-tool",
  "jp-KuusiAi-toolDetail",
  "jp-KuusiAi-note",
  "jp-KuusiAi-time",
  "jp-InternalAnchorLink", // the "¶" heading anchor rendermime adds
];

/** Format a message timestamp for the chat transcript (date + time).
 * Accepts Unix seconds (`.agent` / Python `time.time()`) or milliseconds. */
const formatAiTimestamp = (raw: number): string => {
  if (!Number.isFinite(raw)) {
    return "";
  }
  const ms = raw > 1e12 ? raw : raw * 1000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const readMessageTimestamp = (m: Record<string, unknown>): number | undefined => {
  const t = m.timestamp;
  if (typeof t === "number" && Number.isFinite(t)) {
    return t;
  }
  if (typeof t === "string" && t.trim()) {
    const n = Number(t);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
};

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
      if (el.classList.contains("jp-KuusiAi-blockSource")) {
        // "Show Markdown source" — already literal Markdown, not a code
        // block; copying it must not add a fence around it.
        return `\n${el.textContent ?? ""}\n`;
      }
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
  if (ctx.classList.contains("jp-KuusiAi-blockSource")) {
    // "Show Markdown source" already displays the block's literal Markdown —
    // selecting from it is not "inside a rendered code block", so copying
    // must not fence it like one; return the selection as-is.
    return rawText;
  }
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
  // Last backend/model this `.agent` file was used with (peeked from the
  // manifest before the websocket connects — see `_fetchManifestDefaults`),
  // so reopening the file defaults back to them instead of the global
  // settings. `_manifestPeek` is raced against a short timeout in
  // `_connectWithRestoredDefaults` so a slow/never-answering peek cannot hang
  // the first connect.
  private readonly _manifestPeek: Promise<ManifestDefaults | null>;
  private _pendingDefaultModel: string | null = null;
  private _modelDefaultApplied = false;
  private readonly _log: HTMLElement;
  /** Wraps `_log` so the "scroll to bottom" button can float over its
   * bottom-right corner without scrolling away with the transcript. */
  private _logWrap!: HTMLElement;
  private _scrollBottomBtn!: HTMLButtonElement;
  private readonly _searchBar: HTMLElement;
  private readonly _searchInput: HTMLInputElement;
  private readonly _searchMeta: HTMLElement;
  private _searchOpen = false;
  private _searchHits: HTMLElement[] = [];
  private _searchIndex = -1;
  private _searchRefreshTimer: number | null = null;
  /** Inline (not floating) jump list of every prompt sent in this chat, in
   * normal document flow above the transcript — same toggle/placement idiom
   * as `_searchBar`, not an absolutely-positioned dropdown like the Article
   * Outline menu, since this sits beside live-streaming content rather than
   * over a static document. One entry per `_appendUser` call, so it covers
   * both newly sent prompts and ones replayed from saved history. */
  private readonly _outlineBar: HTMLElement;
  private readonly _outlineList: HTMLElement;
  private readonly _outlineEmpty: HTMLElement;
  private _outlineTitle!: HTMLElement;
  private _outlineOpen = false;
  private _promptOutline: Array<{
    el: HTMLElement;
    text: string;
    /** Unix seconds the prompt was sent; unknown for old history without one. */
    at?: number;
  }> = [];
  private _activityTab: ActivityTab = readChoice(
    ACTIVITY_TAB_KEY,
    ["agent", "user"],
    "user",
  );
  private _userActivityView: UserActivityView = readChoice(
    USER_ACTIVITY_VIEW_KEY,
    ["calendar", "bars"],
    "calendar",
  );
  private readonly _drawer: HTMLElement;
  private readonly _drawerToggle: HTMLButtonElement;
  private readonly _drawerBody: HTMLElement;
  private readonly _statusEl: HTMLElement;
  private readonly _drawerMetaEl: HTMLElement;
  /** Context-window percentage on the Ready bar, and its full line inside. */
  private _usageEl!: HTMLElement;
  private _usageDetailEl!: HTMLElement;
  private readonly _modesEl: HTMLElement;
  private readonly _controlsEl: HTMLElement;
  /** True once a `"modes"` event has reported the agent's real ACP session
   * modes (the dedicated `session/set_mode` RPC) — an "Auto"-style permission
   * posture switch like Cursor's lives behind that, not `set_config_option`.
   * See `_renderModeControl` / `acp_bridge.py`'s `_modes_to_dict`. */
  private _hasRealModes = false;
  private readonly _activityListEl: HTMLElement;
  private _sessionEmptyEl!: HTMLElement;
  private _drawerCollapsed: Record<DrawerSectionId, boolean> =
    readDrawerCollapsed();
  private readonly _drawerSections = new Map<
    DrawerSectionId,
    {
      el: HTMLElement;
      body: HTMLElement;
      title: HTMLElement;
      caret: HTMLElement;
      head: HTMLButtonElement;
    }
  >();
  private _skillsBody!: HTMLElement;
  private _skillsEmptyEl!: HTMLElement;
  private _skillsListEl!: HTMLElement;
  /** Available-item counts shown as "(N)" after a drawer section's title. */
  private _drawerSectionCounts: Partial<Record<DrawerSectionId, number>> = {
    skills: 0,
    apps: 0,
  };
  private readonly _selects = new Map<string, HTMLSelectElement>();
  private readonly _input: HTMLTextAreaElement;
  private _sendBtn!: HTMLButtonElement;
  private _inputBar!: HTMLElement;
  private _attachmentsEl!: HTMLElement;
  private _attachments: PromptAttachment[] = [];
  private _queueEl!: HTMLElement;
  private _queue: QueuedPrompt[] = [];
  private _queueDragId: string | null = null;
  // "Make way" reorder preview — same technique as the Mind Map node drag
  // (see mindMapNodeDrag.ts): no live measurement, just index arithmetic
  // against a snapshot taken once at drag start, written as a plain
  // `transform` the scoped CSS transition then animates for free.
  private _queueDragFromIndex = -1;
  private _queueSlotSize = 0;
  private _queueDragStartY = 0;
  /** Latest pointer height and the list's scroll position at pointerdown —
   * what a drag through a scrolling queue is measured from. */
  private _queueDragY = 0;
  private _queueDragStartScroll = 0;
  private _queueScrollFrame: number | null = null;
  // Queue card above the input: collapsed summary ("Queue (N)") + body (Hold
  // switch + the queue list). Hold parks every send regardless of busy state —
  // separate from, and ORed with, the global queueMode condition in `_send()`.
  private _queueCard!: HTMLElement;
  private _queueSummary!: HTMLButtonElement;
  private _queueBadge!: HTMLElement;
  private _queueBody!: HTMLElement;
  private _queueHoldSwitch!: HTMLButtonElement;
  private _queueCardExpanded = false;
  private _queueHold = false;
  private _drawerExpanded = false;
  private readonly _activityLines: string[] = [];
  /** After opening a `.agent`, keep pinning the log to the bottom until history
   * Markdown finishes rendering (and once more when the tab becomes visible). */
  private _scrollBottomPending = false;
  /** Start ACP only after history (or a short fallback) so open is not blank. */
  private _pendingAutostart = false;
  private _autostartTimer: number | null = null;
  /** Sticky boxed notice above the input when the selected agent is missing. */
  private _agentBanner!: HTMLElement;
  private readonly _openAgentGuide?: (agentId?: string) => void;
  // Backend switcher: a logo button at the left of the input bar with a pop-up
  // (upward) menu of the available agents.
  /** Install status per agent from `GET kuusi-ai/agents`; null until it answers
   * (or forever, on a server without the route). */
  private _agentInstall: Record<string, AgentInstallInfo> | null = null;
  private _verifiedAgents: Set<string> = readVerifiedAgents();
  private _backendBtn!: HTMLButtonElement;
  private _backendMenu!: HTMLElement;
  private _onDocPointer: ((ev: PointerEvent) => void) | null = null;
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
  /** One timestamp per assistant turn (thinking / tools / prose share it). */
  private _assistantStampShown = false;
  private _client: AiSessionClient | null = null;
  private _connectionState: AgentConnectionState = "idle";
  private _connectBtn: HTMLButtonElement | null = null;
  private _connectTimer: number | null = null;
  private _emptyEl: HTMLElement | null = null;
  private _busy = false;
  private _busyStart = 0;
  private _spinFrame = 0;
  private _timer: number | null = null;
  // Autosave: pack the chat to its .agent periodically so a crash / unclean
  // close loses at most one interval of messages, not the whole session.
  private _autosaveTimer: number | null = null;
  private _dirty = false;
  private _agentPath: string | undefined;
  private readonly _rendermime: IRenderMimeRegistry;

  constructor(options: {
    docTracker: ActiveDocTracker;
    rendermime: IRenderMimeRegistry;
    title?: string;
    agentPath?: string;
    /** Opens the in-app “Add an agent” guide (install Claude / Cursor / Antigravity / Codex / Copilot / OpenCode). */
    openAgentGuide?: (agentId?: string) => void;
  }) {
    super();
    this._docTracker = options.docTracker;
    this._rendermime = options.rendermime;
    this._agentPath = options.agentPath;
    this._openAgentGuide = options.openAgentGuide;
    this._manifestPeek = this._fetchManifestDefaults();
    void this._refreshAgentInstall();
    this.addClass("jp-KuusiAi");
    this.title.label = options.title ?? "Kuusi AI Agent";
    this.title.closable = true;

    this._log = document.createElement("div");
    this._log.className = "jp-KuusiAi-log";
    // Copying a selection in the transcript yields the Markdown source of the
    // blocks it touches, not the rendered text.
    this._log.addEventListener("copy", (ev) => this._onCopy(ev));
    this._emptyEl = document.createElement("div");
    this._emptyEl.className = "jp-KuusiAi-empty";
    this._emptyEl.innerHTML =
      `<div class="jp-KuusiAi-emptyTitle">Kuusi AI Agent</div>` +
      `<div class="jp-KuusiAi-emptyBody">Ask Claude, Cursor, Antigravity, Codex, GitHub Copilot, or OpenCode about this workspace. ` +
      `Replies arrive as Markdown blocks you can insert into the open document.</div>` +
      `<div class="jp-KuusiAi-emptyLoading" hidden>Loading conversation…</div>`;
    this._log.appendChild(this._emptyEl);
    this._log.addEventListener("scroll", () => this._updateScrollBottomButton());

    // Floating "scroll to bottom" button, bottom-right of the transcript —
    // a sibling of `_log` (not a child of it), so it stays put while `_log`
    // itself scrolls underneath it.
    this._logWrap = document.createElement("div");
    this._logWrap.className = "jp-KuusiAi-logWrap";
    this._scrollBottomBtn = document.createElement("button");
    this._scrollBottomBtn.type = "button";
    this._scrollBottomBtn.className = "jp-KuusiAi-scrollBottomBtn";
    this._scrollBottomBtn.title = "Scroll to bottom";
    this._scrollBottomBtn.setAttribute("aria-label", "Scroll to bottom");
    this._scrollBottomBtn.hidden = true;
    this._scrollBottomBtn.textContent = "↓";
    this._scrollBottomBtn.addEventListener("click", () => {
      this._log.scrollTo({ top: this._log.scrollHeight, behavior: "smooth" });
    });
    this._logWrap.append(this._log, this._scrollBottomBtn);

    // Find bar (toggled from the document toolbar Search button).
    this._searchBar = document.createElement("div");
    this._searchBar.className = "jp-KuusiAi-searchBar";
    this._searchBar.hidden = true;
    this._searchBar.setAttribute("role", "search");
    this._searchInput = document.createElement("input");
    this._searchInput.type = "search";
    this._searchInput.className = "jp-KuusiAi-searchInput";
    this._searchInput.placeholder = "Search conversation…";
    this._searchInput.setAttribute("aria-label", "Search conversation history");
    this._searchInput.autocomplete = "off";
    this._searchInput.spellcheck = false;
    this._searchInput.addEventListener("input", () => this._applySearch());
    this._searchInput.addEventListener("keydown", (ev) => this._onSearchKey(ev));
    this._searchMeta = document.createElement("span");
    this._searchMeta.className = "jp-KuusiAi-searchMeta";
    this._searchMeta.textContent = "";
    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "jp-KuusiAi-searchNav";
    prevBtn.textContent = "‹";
    prevBtn.title = "Previous match";
    prevBtn.setAttribute("aria-label", "Previous match");
    prevBtn.addEventListener("click", () => this._stepSearch(-1));
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "jp-KuusiAi-searchNav";
    nextBtn.textContent = "›";
    nextBtn.title = "Next match";
    nextBtn.setAttribute("aria-label", "Next match");
    nextBtn.addEventListener("click", () => this._stepSearch(1));
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "jp-KuusiAi-searchClose";
    closeBtn.textContent = "×";
    closeBtn.title = "Close search";
    closeBtn.setAttribute("aria-label", "Close search");
    closeBtn.addEventListener("click", () => this.toggleSearch(false));
    this._searchBar.append(
      this._searchInput,
      prevBtn,
      nextBtn,
      this._searchMeta,
      closeBtn,
    );

    // Prompt outline (toggled from the document toolbar's Outline button).
    this._outlineBar = document.createElement("div");
    this._outlineBar.className = "jp-KuusiAi-outlineBar";
    this._outlineBar.hidden = true;
    const outlineHead = document.createElement("div");
    outlineHead.className = "jp-KuusiAi-outlineHead";
    const outlineTitle = document.createElement("span");
    outlineTitle.className = "jp-KuusiAi-outlineTitle";
    outlineTitle.textContent = "Prompts (0)";
    this._outlineTitle = outlineTitle;
    const outlineCloseBtn = document.createElement("button");
    outlineCloseBtn.type = "button";
    outlineCloseBtn.className = "jp-KuusiAi-outlineClose";
    outlineCloseBtn.textContent = "×";
    outlineCloseBtn.title = "Close prompt outline";
    outlineCloseBtn.setAttribute("aria-label", "Close prompt outline");
    outlineCloseBtn.addEventListener("click", () => this.toggleOutline(false));
    outlineHead.append(outlineTitle, outlineCloseBtn);
    this._outlineList = document.createElement("div");
    this._outlineList.className = "jp-KuusiAi-outlineList";
    this._outlineList.setAttribute("role", "list");
    this._outlineEmpty = document.createElement("div");
    this._outlineEmpty.className = "jp-KuusiAi-outlineEmpty";
    this._outlineEmpty.textContent = "No prompts sent yet.";
    this._outlineBar.append(outlineHead, this._outlineList, this._outlineEmpty);

    this._statusEl = document.createElement("div");
    this._statusEl.className = "jp-KuusiAi-status";
    this._syncStatusText();

    this._drawerMetaEl = document.createElement("div");
    this._drawerMetaEl.className = "jp-KuusiAi-drawerMeta";
    this._drawerMetaEl.hidden = true;
    this._drawerMetaEl.setAttribute("aria-hidden", "true");

    this._modesEl = document.createElement("div");
    this._modesEl.className = "jp-KuusiAi-controls";

    this._controlsEl = document.createElement("div");
    this._controlsEl.className = "jp-KuusiAi-controls";

    this._activityListEl = document.createElement("div");
    this._activityListEl.className = "jp-KuusiAi-drawerActivity";

    this._drawer = document.createElement("div");
    this._drawer.className = "jp-KuusiAi-drawer";
    this._drawerToggle = document.createElement("button");
    this._drawerToggle.type = "button";
    this._drawerToggle.className = "jp-KuusiAi-drawerSummary";
    this._drawerToggle.setAttribute("aria-expanded", "false");
    const caret = document.createElement("span");
    caret.className = "jp-KuusiAi-drawerCaret";
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = "▸";
    this._usageEl = document.createElement("div");
    this._usageEl.className = "jp-KuusiAi-drawerUsage";
    this._usageEl.hidden = true;
    this._drawerToggle.append(this._statusEl, this._drawerMetaEl, this._usageEl, caret);
    this._drawerToggle.addEventListener("click", () => {
      this._setDrawerExpanded(!this._drawerExpanded);
    });

    this._drawerBody = document.createElement("div");
    this._drawerBody.className = "jp-KuusiAi-drawerBody";
    this._drawerBody.hidden = true;

    const sessionSection = this._makeDrawerSection(
      "session",
      "Mode and model for this chat",
    );
    this._usageDetailEl = document.createElement("div");
    this._usageDetailEl.className = "jp-KuusiAi-usageDetail";
    this._usageDetailEl.hidden = true;
    sessionSection.body.append(this._modesEl, this._controlsEl, this._usageDetailEl);
    this._sessionEmptyEl = document.createElement("p");
    this._sessionEmptyEl.className = "jp-KuusiAi-drawerPlaceholder";
    this._sessionEmptyEl.textContent =
      "Connect an agent to see mode and model options.";
    sessionSection.body.append(this._sessionEmptyEl);

    const actionsSection = this._makeDrawerSection(
      "actions",
      "Common tasks — click to put the prompt into the input",
    );
    actionsSection.body.append(this._makeActionList());

    const skillsSection = this._makeDrawerSection(
      "skills",
      "Slash skills reported by the connected agent — click to insert into the input",
    );
    this._skillsBody = skillsSection.body;
    this._skillsEmptyEl = document.createElement("p");
    this._skillsEmptyEl.className = "jp-KuusiAi-drawerPlaceholder";
    this._skillsEmptyEl.textContent = "Not reported by this agent yet.";
    this._skillsListEl = document.createElement("div");
    this._skillsListEl.className = "jp-KuusiAi-skillList";
    this._skillsListEl.hidden = true;
    this._skillsBody.append(this._skillsEmptyEl, this._skillsListEl);
    this._updateSectionTitle("skills");

    const appsSection = this._makeDrawerSection(
      "apps",
      "MCP tools and connected apps",
    );
    const appsPh = document.createElement("p");
    appsPh.className = "jp-KuusiAi-drawerPlaceholder";
    appsPh.textContent = "MCP / app connections will appear here.";
    appsSection.body.append(appsPh);

    const activitySection = this._makeDrawerSection(
      "activity",
      "Tool calls in this session",
    );
    activitySection.body.append(this._activityListEl);
    this._renderActivityList();

    this._drawerBody.append(
      sessionSection.el,
      actionsSection.el,
      activitySection.el,
      skillsSection.el,
      appsSection.el,
    );
    this._drawer.append(this._drawerToggle, this._drawerBody);
    this._setDrawerExpanded(readDrawerExpanded());

    const bar = document.createElement("div");
    bar.className = "jp-KuusiAi-inputBar";
    this._inputBar = bar;
    // Drag a file / notebook cell (Lumino) or a text selection (native) onto the
    // input to attach it. File-browser drops become @paths; cell/selection drops
    // become attachment chips (preview ≤3 lines, full text sent on Send).
    bar.addEventListener("lm-dragenter", (ev) => this._onDragOver(ev));
    bar.addEventListener("lm-dragover", (ev) => this._onDragOver(ev));
    bar.addEventListener("lm-dragleave", (ev) => this._onDragLeave(ev));
    bar.addEventListener("lm-drop", (ev) => this._onDrop(ev));
    bar.addEventListener("dragenter", (ev) => this._onNativeDragOver(ev));
    bar.addEventListener("dragover", (ev) => this._onNativeDragOver(ev));
    bar.addEventListener("dragleave", (ev) => this._onNativeDragLeave(ev));
    bar.addEventListener("drop", (ev) => this._onNativeDrop(ev));

    this._queueEl = document.createElement("div");
    this._queueEl.className = "jp-KuusiAi-queue";
    this._queueEl.hidden = true;

    // Queue card — a sibling of the "Ready" session drawer, appended right
    // below it (see the final `this.node.append(...)` below), same card
    // idiom: a collapsed "Queue (N)" summary that expands to a Hold switch + the
    // queue list, capped to ~5 rows with the rest reachable by scrolling.
    this._queueCard = document.createElement("div");
    this._queueCard.className = "jp-KuusiAi-queueCard";

    this._queueSummary = document.createElement("button");
    this._queueSummary.type = "button";
    this._queueSummary.className = "jp-KuusiAi-queueCardSummary";
    this._queueSummary.setAttribute("aria-expanded", "false");
    const queueLabel = document.createElement("span");
    queueLabel.className = "jp-KuusiAi-queueCardLabel";
    queueLabel.textContent = "Queue";
    this._queueBadge = document.createElement("span");
    this._queueBadge.className = "jp-KuusiAi-queueCardBadge";
    this._queueBadge.hidden = true;
    const queueCaret = document.createElement("span");
    queueCaret.className = "jp-KuusiAi-queueCardCaret";
    queueCaret.setAttribute("aria-hidden", "true");
    queueCaret.textContent = "▸";
    this._queueSummary.append(queueLabel, this._queueBadge, queueCaret);
    this._queueSummary.addEventListener("click", () => {
      this._setQueueCardExpanded(!this._queueCardExpanded);
    });

    this._queueBody = document.createElement("div");
    this._queueBody.className = "jp-KuusiAi-queueCardBody";
    this._queueBody.hidden = true;

    const holdRow = document.createElement("div");
    holdRow.className = "jp-KuusiAi-queueHold";
    const holdLabel = document.createElement("span");
    holdLabel.className = "jp-KuusiAi-queueHoldLabel";
    holdLabel.textContent = "Hold — park every send instead of sending";
    this._queueHoldSwitch = document.createElement("button");
    this._queueHoldSwitch.type = "button";
    this._queueHoldSwitch.className = "jp-KuusiPanelWidget-switch";
    this._queueHoldSwitch.setAttribute("role", "switch");
    this._queueHoldSwitch.setAttribute("aria-checked", "false");
    this._queueHoldSwitch.setAttribute("aria-label", "Hold — park every send instead of sending");
    this._queueHoldSwitch.title =
      "While on, every send is parked here instead of sent, even while idle. Queued items only leave via Send now, edit, or turning Hold off.";
    const holdThumb = document.createElement("span");
    holdThumb.className = "jp-KuusiPanelWidget-switchThumb";
    holdThumb.setAttribute("aria-hidden", "true");
    this._queueHoldSwitch.appendChild(holdThumb);
    this._queueHoldSwitch.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._setQueueHold(!this._queueHold);
    });
    holdRow.append(holdLabel, this._queueHoldSwitch);

    this._queueBody.append(holdRow, this._queueEl);
    this._queueCard.append(this._queueSummary, this._queueBody);
    this._setQueueCardExpanded(readQueueCardExpanded());

    this._attachmentsEl = document.createElement("div");
    this._attachmentsEl.className = "jp-KuusiAi-attachments";
    this._attachmentsEl.hidden = true;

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
    this._syncSendButton();

    // Backend switcher (left of the input): a logo button that opens an upward
    // menu of the available agents.
    this._backendBtn = document.createElement("button");
    this._backendBtn.type = "button";
    this._backendBtn.className = "jp-KuusiAi-backendBtn";
    this._backendBtn.setAttribute("aria-haspopup", "menu");
    this._backendBtn.setAttribute("aria-expanded", "false");
    this._backendBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (this._backendMenu.hidden) {
        this._openBackendMenu();
      } else {
        this._closeBackendMenu();
      }
    });
    this._backendMenu = document.createElement("div");
    this._backendMenu.className = "jp-KuusiAi-backendMenu";
    this._backendMenu.setAttribute("role", "menu");
    this._backendMenu.hidden = true;
    this._renderBackendButton();

    const row = document.createElement("div");
    row.className = "jp-KuusiAi-inputRow";
    row.append(this._backendBtn, this._input, this._sendBtn);
    bar.append(this._attachmentsEl, row, this._backendMenu);

    this._agentBanner = document.createElement("div");
    this._agentBanner.className = "jp-KuusiAi-agentBanner";
    this._agentBanner.hidden = true;
    this._agentBanner.setAttribute("role", "status");

    this.node.append(
      this._searchBar,
      this._outlineBar,
      this._logWrap,
      this._drawer,
      this._queueCard,
      this._agentBanner,
      bar,
    );

    // ⌘/Ctrl+F opens conversation search when this chat has focus.
    this.node.addEventListener("keydown", (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "f") {
        ev.preventDefault();
        this.toggleSearch(true);
      }
    });
  }

  /** Show or hide the conversation find bar (toolbar Search / Esc / ⌘F). */
  toggleSearch(force?: boolean): void {
    const open = force ?? !this._searchOpen;
    this._searchOpen = open;
    this._searchBar.hidden = !open;
    if (!open) {
      if (this._searchRefreshTimer !== null) {
        window.clearTimeout(this._searchRefreshTimer);
        this._searchRefreshTimer = null;
      }
      this._searchInput.value = "";
      this._clearSearchHighlights();
      this._searchMeta.textContent = "";
      return;
    }
    this._searchInput.focus();
    this._searchInput.select();
    this._applySearch();
  }

  /** Show or hide the prompt outline (toolbar Outline button). */
  toggleOutline(force?: boolean): void {
    const open = force ?? !this._outlineOpen;
    this._outlineOpen = open;
    this._outlineBar.hidden = !open;
  }

  /** Rebuild the prompt outline list from `_promptOutline` — one row per
   * prompt sent (or replayed from history), click to scroll the transcript
   * to it. Cheap enough to call on every `_appendUser`, same as the Queue
   * card re-rendering in full on every change. */
  private _renderOutlineList(): void {
    this._outlineList.replaceChildren();
    this._outlineEmpty.hidden = this._promptOutline.length > 0;
    this._outlineTitle.textContent = `Prompts (${this._promptOutline.length})`;

    this._promptOutline.forEach((entry, index) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "jp-KuusiAi-outlineItem";
      row.setAttribute("role", "listitem");
      const order = document.createElement("span");
      order.className = "jp-KuusiAi-outlineOrder";
      order.textContent = String(index + 1);
      const label = document.createElement("span");
      label.className = "jp-KuusiAi-outlineLabel";
      label.textContent = entry.text.replace(/\s+/g, " ").trim();
      label.title = entry.text;
      row.append(order, label);
      row.addEventListener("click", () => {
        entry.el.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      this._outlineList.append(row);
    });
  }

  private _sectionLabel(id: DrawerSectionId): string {
    const base =
      id === "skills" ? `${backendLabel(this._agentId)} Skills` : DRAWER_SECTION_LABEL[id];
    const count = this._drawerSectionCounts[id];
    return count === undefined ? base : `${base} (${count})`;
  }

  /** Re-render a section's title/aria-label — e.g. after its item count or the
   * backend (skills are labelled per-agent) changes, without touching collapse state. */
  private _updateSectionTitle(id: DrawerSectionId): void {
    const entry = this._drawerSections.get(id);
    if (!entry) {
      return;
    }
    const label = this._sectionLabel(id);
    entry.title.textContent = label;
    entry.head.setAttribute(
      "aria-label",
      this._drawerCollapsed[id] ? `Expand ${label}` : `Collapse ${label}`,
    );
  }

  private _makeDrawerSection(
    id: DrawerSectionId,
    hint: string,
  ): { el: HTMLElement; body: HTMLElement } {
    const el = document.createElement("section");
    el.className = "jp-KuusiAi-drawerSection";
    el.dataset.section = id;

    const head = document.createElement("button");
    head.type = "button";
    head.className = "jp-KuusiAi-drawerSectionHead";
    head.title = hint;

    const title = document.createElement("span");
    title.className = "jp-KuusiAi-drawerSectionTitle";
    const label = this._sectionLabel(id);
    title.textContent = label;

    const caret = document.createElement("span");
    caret.className = "jp-KuusiAi-drawerSectionCaret";
    caret.setAttribute("aria-hidden", "true");

    head.append(title, caret);
    head.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this._setDrawerSectionCollapsed(id, !this._drawerCollapsed[id]);
    });

    const body = document.createElement("div");
    body.className = "jp-KuusiAi-drawerSectionBody";
    el.append(head, body);
    this._drawerSections.set(id, { el, body, title, caret, head });
    this._applyDrawerSectionCollapsed(id);
    return { el, body };
  }

  private _setDrawerSectionCollapsed(
    id: DrawerSectionId,
    collapsed: boolean,
  ): void {
    this._drawerCollapsed = { ...this._drawerCollapsed, [id]: collapsed };
    writeDrawerCollapsed(this._drawerCollapsed);
    this._applyDrawerSectionCollapsed(id);
  }

  private _applyDrawerSectionCollapsed(id: DrawerSectionId): void {
    const entry = this._drawerSections.get(id);
    if (!entry) {
      return;
    }
    const collapsed = this._drawerCollapsed[id] === true;
    entry.el.classList.toggle("is-collapsed", collapsed);
    entry.body.hidden = collapsed;
    entry.caret.textContent = collapsed ? "▸" : "▾";
    entry.head.setAttribute("aria-expanded", collapsed ? "false" : "true");
    const label = this._sectionLabel(id);
    entry.head.setAttribute(
      "aria-label",
      collapsed ? `Expand ${label}` : `Collapse ${label}`,
    );
  }

  /** Mode / model / effort on the Ready bar (right of status). */
  private _updateDrawerMeta(): void {
    const parts: string[] = [];
    for (const id of DRAWER_META_IDS) {
      const select = this._selects.get(id);
      if (!select || !select.value) {
        continue;
      }
      const opt = select.selectedOptions[0];
      const label = (opt?.textContent || select.value).trim();
      if (label) {
        parts.push(label);
      }
    }
    if (parts.length === 0) {
      this._drawerMetaEl.hidden = true;
      this._drawerMetaEl.textContent = "";
      this._drawerMetaEl.removeAttribute("title");
      return;
    }
    this._drawerMetaEl.hidden = false;
    this._drawerMetaEl.textContent = parts.join(" · ");
    this._drawerMetaEl.title = parts.join(" · ");
  }

  /** Numbers the agent cannot give (no window size) leave the last ones up. */
  private _renderUsage(used: unknown, size: unknown): void {
    const usage = contextUsage(used, size);
    if (usage) {
      this._showUsage(usage);
    }
  }

  private _showUsage(usage: { percent: number; detail: string } | null): void {
    const high = !!usage && usage.percent >= CONTEXT_WARN_PERCENT;
    for (const el of [this._usageEl, this._usageDetailEl]) {
      el.hidden = !usage;
      el.classList.toggle("is-high", high);
      el.title = usage?.detail ?? "";
    }
    this._usageEl.textContent = usage ? `${usage.percent}%` : "";
    this._usageDetailEl.textContent = usage?.detail ?? "";
  }

  private _makeActionList(): HTMLElement {
    const list = document.createElement("div");
    list.className = "jp-KuusiAi-skillList";
    for (const action of QUICK_ACTIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "jp-KuusiAi-skillRow";
      btn.title = action.prompt;
      const nameEl = document.createElement("span");
      nameEl.className = "jp-KuusiAi-skillName";
      nameEl.textContent = action.label;
      const descEl = document.createElement("span");
      descEl.className = "jp-KuusiAi-skillDesc";
      descEl.textContent = action.description;
      btn.append(nameEl, descEl);
      btn.addEventListener("click", () => this._useAction(action.prompt));
      list.append(btn);
    }
    return list;
  }

  /** The preset goes first; a draft already typed follows it (the text to
   * polish, or an extra instruction). */
  private _useAction(prompt: string): void {
    const draft = this._input.value.trim();
    this._input.value = draft ? `${prompt}\n\n${draft}` : prompt;
    this._input.focus();
    const end = this._input.value.length;
    this._input.setSelectionRange(end, end);
  }

  private _renderSkills(raw: unknown): void {
    const items: Array<{ name: string; description: string }> = [];
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (typeof entry === "string") {
          const name = skillSlashName(entry);
          if (name) {
            items.push({ name, description: "" });
          }
          continue;
        }
        if (!entry || typeof entry !== "object") {
          continue;
        }
        const rec = entry as Record<string, unknown>;
        const name = skillSlashName(String(rec.name ?? ""));
        if (!name) {
          continue;
        }
        items.push({
          name,
          description: String(rec.description ?? "").trim(),
        });
      }
    }

    this._drawerSectionCounts.skills = items.length;
    this._updateSectionTitle("skills");

    this._skillsListEl.replaceChildren();
    if (items.length === 0) {
      this._skillsEmptyEl.hidden = false;
      this._skillsEmptyEl.textContent = "Not reported by this agent yet.";
      this._skillsListEl.hidden = true;
      return;
    }

    this._skillsEmptyEl.hidden = true;
    this._skillsListEl.hidden = false;
    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "jp-KuusiAi-skillRow";
      const tip = item.description
        ? `${item.name} — ${item.description}`
        : `Insert ${item.name} into the input`;
      btn.title = tip;
      btn.setAttribute("aria-label", tip);

      const nameEl = document.createElement("span");
      nameEl.className = "jp-KuusiAi-skillName";
      nameEl.textContent = item.name;

      const descEl = document.createElement("span");
      descEl.className = "jp-KuusiAi-skillDesc";
      descEl.textContent = item.description || "—";

      btn.append(nameEl, descEl);
      btn.addEventListener("click", () => {
        this._insertAtCursor(`${item.name} `);
        this._input.focus();
        this._onInput();
      });
      this._skillsListEl.append(btn);
    }
  }

  private _setDrawerExpanded(expanded: boolean): void {
    this._drawerExpanded = expanded;
    this._drawer.classList.toggle("is-expanded", expanded);
    this._drawerBody.hidden = !expanded;
    this._drawerToggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    const caret = this._drawerToggle.querySelector(".jp-KuusiAi-drawerCaret");
    if (caret) {
      caret.textContent = expanded ? "▾" : "▸";
    }
    writeDrawerExpanded(expanded);
  }

  private _setQueueCardExpanded(expanded: boolean): void {
    this._queueCardExpanded = expanded;
    this._queueCard.classList.toggle("is-expanded", expanded);
    this._queueBody.hidden = !expanded;
    this._queueSummary.setAttribute("aria-expanded", expanded ? "true" : "false");
    const caret = this._queueSummary.querySelector(".jp-KuusiAi-queueCardCaret");
    if (caret) {
      caret.textContent = expanded ? "▾" : "▸";
    }
    writeQueueCardExpanded(expanded);
  }

  /** Flip the Hold switch: on parks every send regardless of busy state; off
   * returns to the plain queueMode condition. Never touches existing items. */
  private _setQueueHold(on: boolean): void {
    if (!this._applyQueueHold(on)) {
      return;
    }
    this._dirty = true; // Hold state changed — persist on the next autosave
    this._scheduleAutosave();
  }

  /** The state + UI write `_setQueueHold` shares with restoring Hold from a
   * reopened `.agent` ("queue" event) — that path must not mark dirty or it
   * would re-autosave content the file already has. Returns whether it did
   * anything (false when `on` already matches). */
  private _applyQueueHold(on: boolean): boolean {
    if (on === this._queueHold) {
      return false;
    }
    this._queueHold = on;
    this._queueHoldSwitch.classList.toggle("is-on", on);
    this._queueHoldSwitch.setAttribute("aria-checked", on ? "true" : "false");
    if (!this._busy) {
      this._sendBtn.textContent = on ? "Queue" : "Send";
      this._sendBtn.classList.toggle("jp-mod-queue", on);
    }
    return true;
  }

  /** The Activity section: Agent Activity (tool calls) and User Activity
   * (prompts per day, as a calendar or a bar chart — the user's pick). */
  private _renderActivityList(): void {
    this._activityListEl.replaceChildren();

    const tabs = document.createElement("div");
    tabs.className = "jp-KuusiAi-activityTabs";
    tabs.setAttribute("role", "tablist");
    const tabLabels: Array<[ActivityTab, string]> = [
      ["user", "User Activity"],
      ["agent", "Agent Activity"],
    ];
    for (const [id, label] of tabLabels) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "jp-KuusiAi-activityTab";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(this._activityTab === id));
      tab.classList.toggle("is-active", this._activityTab === id);
      tab.textContent = label;
      tab.addEventListener("click", () => {
        this._activityTab = id;
        writeChoice(ACTIVITY_TAB_KEY, id);
        this._renderActivityList();
      });
      tabs.append(tab);
    }
    this._activityListEl.append(tabs);

    if (this._activityTab === "user") {
      this._renderUserActivity();
    } else {
      this._renderAgentActivity();
    }
  }

  private _renderAgentActivity(): void {
    if (this._activityLines.length === 0) {
      const empty = document.createElement("p");
      empty.className = "jp-KuusiAi-drawerPlaceholder";
      empty.textContent = "No tool activity in this session yet.";
      this._activityListEl.append(empty);
      return;
    }
    const list = document.createElement("ul");
    list.className = "jp-KuusiAi-drawerActivityList";
    // Newest first — easier to scan what just happened.
    for (let i = this._activityLines.length - 1; i >= 0; i -= 1) {
      const li = document.createElement("li");
      li.textContent = this._activityLines[i];
      list.append(li);
    }
    this._activityListEl.append(list);
  }

  /** Prompts sent in this chat, per day. Prompts replayed from history count
   * when the saved message has a timestamp. */
  private _renderUserActivity(): void {
    const stamps = this._promptOutline
      .map((entry) => entry.at)
      .filter((at): at is number => at !== undefined);

    const views = document.createElement("div");
    views.className = "jp-KuusiAi-activityViews";
    const viewLabels: Array<[UserActivityView, string]> = [
      ["calendar", "Calendar"],
      ["bars", "Bar chart"],
    ];
    for (const [id, label] of viewLabels) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "jp-KuusiAi-activityView";
      button.classList.toggle("is-active", this._userActivityView === id);
      button.setAttribute("aria-pressed", String(this._userActivityView === id));
      button.textContent = label;
      button.addEventListener("click", () => {
        this._userActivityView = id;
        writeChoice(USER_ACTIVITY_VIEW_KEY, id);
        this._renderActivityList();
      });
      views.append(button);
    }
    const total = document.createElement("span");
    total.className = "jp-KuusiAi-activityTotal";
    total.textContent = `${stamps.length} prompt${stamps.length === 1 ? "" : "s"}`;
    views.append(total);
    this._activityListEl.append(views);

    if (stamps.length === 0) {
      const empty = document.createElement("p");
      empty.className = "jp-KuusiAi-drawerPlaceholder";
      empty.textContent = "No dated prompts in this chat yet.";
      this._activityListEl.append(empty);
      return;
    }

    const counts = countByDay(stamps);
    const today = new Date();
    this._activityListEl.append(
      this._userActivityView === "calendar"
        ? this._buildActivityCalendar(counts, today)
        : this._buildActivityBars(counts, today),
    );
  }

  private _buildActivityCalendar(
    counts: ReadonlyMap<string, number>,
    today: Date,
  ): HTMLElement {
    const grid = document.createElement("div");
    grid.className = "jp-KuusiAi-activityCalendar";
    grid.setAttribute("role", "img");
    grid.setAttribute("aria-label", "Prompts per day");
    for (const week of buildCalendar(counts, today, CALENDAR_WEEKS)) {
      for (const cell of week) {
        const el = document.createElement("span");
        el.className = "jp-KuusiAi-activityCell";
        el.dataset.level = String(cell.level);
        if (cell.future) {
          el.classList.add("is-future");
        } else {
          el.title = `${cell.key}: ${cell.count} prompt${cell.count === 1 ? "" : "s"}`;
        }
        grid.append(el);
      }
    }
    return grid;
  }

  private _buildActivityBars(
    counts: ReadonlyMap<string, number>,
    today: Date,
  ): HTMLElement {
    const bars = buildBars(counts, today, BAR_DAYS);
    const max = Math.max(1, ...bars.map((bar) => bar.count));
    const chart = document.createElement("div");
    chart.className = "jp-KuusiAi-activityBars";
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", "Prompts per day");
    bars.forEach((bar, index) => {
      const column = document.createElement("div");
      column.className = "jp-KuusiAi-activityBarCol";
      column.title = `${bar.key}: ${bar.count} prompt${bar.count === 1 ? "" : "s"}`;
      const value = document.createElement("span");
      value.className = "jp-KuusiAi-activityBarValue";
      value.textContent = bar.count > 0 ? String(bar.count) : "";
      const fill = document.createElement("span");
      fill.className = "jp-KuusiAi-activityBar";
      fill.style.height = `${(bar.count / max) * 100}%`;
      const track = document.createElement("div");
      track.className = "jp-KuusiAi-activityBarTrack";
      track.append(fill);
      // Date axis: the day of the month under every bar, the month on the
      // first bar and wherever it changes.
      const axis = document.createElement("span");
      axis.className = "jp-KuusiAi-activityBarDay";
      const [, month, day] = bar.key.split("-");
      const newMonth = index === 0 || day === "01";
      axis.textContent = newMonth ? `${Number(day)}/${Number(month)}` : String(Number(day));
      column.append(value, track, axis);
      chart.append(column);
    });
    return chart;
  }

  private _pushActivity(line: string): void {
    const text = line.trim();
    if (!text) {
      return;
    }
    this._activityLines.push(text);
    if (this._activityLines.length > 40) {
      this._activityLines.shift();
    }
    this._renderActivityList();
  }

  /** Save the conversation to its .agent file (called from the document toolbar). */
  save(): void {
    this._ensureClient().save(false, this._queueForWire(), this._queueHold);
  }

  /** `_queue` for the wire: same fields, snake_case timestamp to match the
   * rest of the save payload's naming (`tool_call_id`, `config_id`, …). */
  private _queueForWire(): Array<{
    id: string;
    text: string;
    refs: string[];
    queued_at: number;
  }> {
    return this._queue.map((item) => ({
      id: item.id,
      text: item.text,
      refs: item.refs,
      queued_at: item.queuedAt,
    }));
  }

  /** The ACP backend id this chat is currently on. */
  get backend(): string {
    return this._agentId;
  }

  /** Paint the switcher button with the current agent's mark. */
  private _renderBackendButton(): void {
    const state = this._agentState(this._agentId);
    this._backendBtn.innerHTML =
      `${backendIcon(this._agentId)}<span class="jp-KuusiAi-backendCaret" aria-hidden="true">▴</span>` +
      (state === "ready" || state === "missing"
        ? `<span class="jp-KuusiAi-backendDot is-${state}" aria-hidden="true"></span>`
        : "");
    const note = AGENT_STATE_LABEL[state];
    this._backendBtn.title =
      `Agent: ${backendLabel(this._agentId)}${note ? ` (${note})` : ""} — click to switch`;
    this._backendBtn.setAttribute("aria-label", `AI agent: ${backendLabel(this._agentId)}`);
  }

  /** Usable now? The chat's own connection beats the cached picture. */
  private _agentState(id: string): AgentState {
    const info = this._agentInstall?.[id];
    if (id === this._agentId && this._connectionState === "connected") {
      return "ready";
    }
    return resolveAgentState(info, this._verifiedAgents.has(id));
  }

  /** Ask the server which agents are installed, then repaint what shows it. */
  private async _refreshAgentInstall(): Promise<void> {
    try {
      const settings = ServerConnection.makeSettings();
      const response = await ServerConnection.makeRequest(
        URLExt.join(settings.baseUrl, "kuusi-ai", "agents"),
        {},
        settings,
      );
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as {
        agents?: Record<string, AgentInstallInfo>;
      };
      this._agentInstall = data.agents ?? null;
    } catch {
      return;
    }
    if (!this.isDisposed) {
      this._renderBackendButton();
      if (!this._backendMenu.hidden) {
        this._fillBackendMenu();
      }
    }
  }

  /** Open the upward pop-up menu of available agents. */
  private _openBackendMenu(): void {
    this._fillBackendMenu();
    void this._refreshAgentInstall();
    this._backendMenu.hidden = false;
    this._backendBtn.setAttribute("aria-expanded", "true");
    // Close on any pointer down outside the menu/button (capture phase so it runs
    // before the target's own handlers).
    this._onDocPointer = (ev: PointerEvent) => {
      const t = ev.target as Node;
      if (!this._backendMenu.contains(t) && !this._backendBtn.contains(t)) {
        this._closeBackendMenu();
      }
    };
    document.addEventListener("pointerdown", this._onDocPointer, true);
  }

  /** One row per agent: its mark, name, and whether it can be used yet. */
  private _fillBackendMenu(): void {
    this._backendMenu.replaceChildren();
    // Usable agents first: connected, then installed (or unknown), then not
    // installed. Within a group the usual order is kept (sort is stable).
    const rank = (id: string): number => {
      const state = this._agentState(id);
      return state === "ready" ? 0 : state === "missing" ? 2 : 1;
    };
    const ordered = [...AI_BACKENDS].sort((x, y) => rank(x.id) - rank(y.id));
    for (const b of ordered) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "jp-KuusiAi-backendItem";
      item.setAttribute("role", "menuitemradio");
      const active = b.id === this._agentId;
      item.setAttribute("aria-checked", active ? "true" : "false");
      item.classList.toggle("is-active", active);
      const icon = document.createElement("span");
      icon.className = "jp-KuusiAi-backendItemIcon";
      icon.innerHTML = b.icon;
      const label = document.createElement("span");
      label.className = "jp-KuusiAi-backendItemLabel";
      label.textContent = b.label;
      const state = this._agentState(b.id);
      item.classList.add(`is-${state}`);
      const badge = document.createElement("span");
      badge.className = `jp-KuusiAi-backendBadge is-${state}`;
      badge.textContent =
        state === "ready" ? "Ready" : state === "installed" ? "Installed" : state === "missing" ? "Set up" : "";
      item.title = AGENT_STATE_LABEL[state];
      item.append(icon, label, badge);
      item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this._closeBackendMenu();
        if (state === "missing" && this._openAgentGuide) {
          // Nothing to switch to yet: show how to install it instead.
          this._openAgentGuide(b.id);
          return;
        }
        this.switchBackend(b.id);
      });
      this._backendMenu.append(item);
    }
  }

  private _closeBackendMenu(): void {
    this._backendMenu.hidden = true;
    this._backendBtn.setAttribute("aria-expanded", "false");
    if (this._onDocPointer) {
      document.removeEventListener("pointerdown", this._onDocPointer, true);
      this._onDocPointer = null;
    }
  }

  /** Switch this chat to a different ACP backend (from the input-bar picker).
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
    if (this._autostartTimer !== null) {
      window.clearTimeout(this._autostartTimer);
      this._autostartTimer = null;
    }
    this._pendingAutostart = false;
    this._client?.close();
    this._client = null;
    this._setBusy(false);
    // A new agent starts a fresh session; prompts queued for the old one no
    // longer make sense here.
    this._queue = [];
    this._renderQueue();
    // Reset per-session UI and parse state so nothing from the old agent leaks in.
    this._log.replaceChildren();
    if (this._emptyEl) {
      this._log.appendChild(this._emptyEl);
      this._emptyEl.hidden = false;
    }
    this._promptOutline = [];
    this._renderOutlineList();
    this._renderActivityList();
    this._modesEl.replaceChildren();
    this._controlsEl.replaceChildren();
    this._selects.clear();
    this._showUsage(null);
    this._hasRealModes = false;
    this._sessionEmptyEl.hidden = false;
    this._activityLines.length = 0;
    this._renderActivityList();
    this._renderSkills([]);
    this._tools.clear();
    this._part = null;
    this._activity = null;
    this._turnActivities = [];
    this._assistantStampShown = false;
    this._dirty = false;
    this._defaultsApplied = false;
    // A model restored from the manifest belonged to the old backend's model
    // namespace; it means nothing once the backend itself has changed.
    this._modelDefaultApplied = false;
    this._pendingDefaultModel = null;
    this._agentId = id;
    this._renderBackendButton();
    this._updateSectionTitle("skills");
    this._updateDrawerMeta();
    this._setAgentBanner(null);
    this._setConnectionState("idle");
    this._note(`Switched to ${backendLabel(id)} — new conversation.`, "↻");
    this._ensureClient();
  }

  private _onSearchKey(ev: KeyboardEvent): void {
    if (ev.key === "Escape") {
      ev.preventDefault();
      this.toggleSearch(false);
      return;
    }
    if (ev.key === "Enter") {
      ev.preventDefault();
      this._stepSearch(ev.shiftKey ? -1 : 1);
    }
  }

  /** Re-run find after the transcript DOM changes (debounced for streaming). */
  private _scheduleSearchRefresh(): void {
    if (!this._searchOpen || !this._searchInput.value.trim()) {
      return;
    }
    if (this._searchRefreshTimer !== null) {
      window.clearTimeout(this._searchRefreshTimer);
    }
    this._searchRefreshTimer = window.setTimeout(() => {
      this._searchRefreshTimer = null;
      this._applySearch();
    }, 180);
  }

  private _clearSearchHighlights(): void {
    this._log.classList.remove("is-searching");
    this._log
      .querySelectorAll(".is-search-match")
      .forEach((el) => el.classList.remove("is-search-match"));
    this._log.querySelectorAll("mark.jp-KuusiAi-searchHit").forEach((mark) => {
      const parent = mark.parentNode;
      if (!parent) {
        return;
      }
      while (mark.firstChild) {
        parent.insertBefore(mark.firstChild, mark);
      }
      mark.remove();
      if (parent instanceof HTMLElement) {
        parent.normalize();
      }
    });
    this._searchHits = [];
    this._searchIndex = -1;
  }

  /** Wrap case-insensitive matches in `root`'s text nodes; return the marks. */
  private _highlightQuery(root: HTMLElement, query: string): HTMLElement[] {
    const q = query.toLowerCase();
    if (!q) {
      return [];
    }
    const texts: Text[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node as Text;
      const value = text.nodeValue;
      if (!value || !value.toLowerCase().includes(q)) {
        continue;
      }
      const parent = text.parentElement;
      if (
        !parent ||
        parent.closest(
          // .jp-KuusiAi-userCodePreview duplicates the collapsed code block's
          // first lines — skip it so a hit there doesn't double-count the one
          // in the full body right below it.
          "button, .jp-KuusiAi-insert, .jp-KuusiAi-searchHit, .jp-KuusiAi-userCodePreview, script, style",
        )
      ) {
        continue;
      }
      texts.push(text);
    }

    const hits: HTMLElement[] = [];
    for (const text of texts) {
      const value = text.nodeValue ?? "";
      const lower = value.toLowerCase();
      const frag = document.createDocumentFragment();
      let start = 0;
      let idx = lower.indexOf(q, start);
      while (idx !== -1) {
        if (idx > start) {
          frag.append(value.slice(start, idx));
        }
        const mark = document.createElement("mark");
        mark.className = "jp-KuusiAi-searchHit";
        mark.textContent = value.slice(idx, idx + query.length);
        frag.append(mark);
        hits.push(mark);
        start = idx + q.length;
        idx = lower.indexOf(q, start);
      }
      if (start < value.length) {
        frag.append(value.slice(start));
      }
      text.parentNode?.replaceChild(frag, text);
    }
    return hits;
  }

  private _applySearch(): void {
    this._clearSearchHighlights();
    if (!this._searchOpen) {
      this._searchMeta.textContent = "";
      return;
    }
    const query = this._searchInput.value.trim();
    if (!query) {
      this._searchMeta.textContent = "";
      return;
    }

    this._log.classList.add("is-searching");
    const scopes = this._log.querySelectorAll<HTMLElement>(
      ".jp-KuusiAi-user, .jp-KuusiAi-assistant, .jp-KuusiAi-activity",
    );
    const hits: HTMLElement[] = [];
    scopes.forEach((scope) => {
      const found = this._highlightQuery(scope, query);
      if (found.length > 0) {
        scope.classList.add("is-search-match");
        hits.push(...found);
      }
    });
    this._searchHits = hits;
    this._searchIndex = hits.length > 0 ? 0 : -1;
    this._revealSearchHit();
  }

  private _stepSearch(delta: number): void {
    if (this._searchHits.length === 0) {
      return;
    }
    const n = this._searchHits.length;
    this._searchIndex = (this._searchIndex + delta + n) % n;
    this._revealSearchHit();
  }

  private _revealSearchHit(): void {
    const total = this._searchHits.length;
    this._searchHits.forEach((hit, i) => {
      hit.classList.toggle("is-current", i === this._searchIndex);
    });
    if (total === 0) {
      this._searchMeta.textContent = "No matches";
      return;
    }
    this._searchMeta.textContent = `${this._searchIndex + 1} / ${total}`;
    const current = this._searchHits[this._searchIndex];
    current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  /** Toolbar item: Connect / Connecting… / Connected. Owned by this chat. */
  createConnectToolbarItem(): Widget {
    const wrap = new Widget();
    wrap.addClass("jp-Toolbar-item");
    wrap.addClass("jp-KuusiAi-connect");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "jp-KuusiAi-connectBtn";
    btn.addEventListener("click", () => this._onConnectClick());
    wrap.node.appendChild(btn);
    this._connectBtn = btn;
    this._syncConnectButton();
    return wrap;
  }

  private _setConnectionState(state: AgentConnectionState): void {
    if (this._connectionState === state) {
      return;
    }
    this._connectionState = state;
    this._renderBackendButton();
    if (this._connectTimer !== null) {
      window.clearTimeout(this._connectTimer);
      this._connectTimer = null;
    }
    if (state === "connecting") {
      this._connectTimer = window.setTimeout(() => {
        if (this._connectionState !== "connecting") {
          return;
        }
        this._setConnectionState("idle");
        this._note(
          "Still connecting — the AI server route may be unavailable, or the agent is hung. " +
            "Check Guide, then click Connect to retry.",
          "✗",
          true,
        );
      }, CONNECT_TIMEOUT_MS);
    }
    this._syncConnectButton();
    this._syncStatusText();
    this._syncSendButton();
  }

  /**
   * "Ready" means an agent actually answered Connect — not just that no turn
   * is running. Idle/connecting must read as such, or the status line claims
   * readiness the user hasn't asked for yet (Connect is a manual step).
   */
  private _syncStatusText(): void {
    if (this._busy) {
      return; // _tick() owns the "Working…" text while a turn runs.
    }
    this._statusEl.textContent =
      this._connectionState === "connected"
        ? "Ready"
        : this._connectionState === "connecting"
          ? "Connecting…"
          : "Not connected";
  }

  /** No agent to answer, nothing to send: Send stays disabled until actually
   * Connected (busy never overlaps this — a turn can't be running without
   * one), so a prompt typed while idle/connecting can't go anywhere by
   * mistake. `_send()` has the same check, for Enter as well as this click. */
  private _syncSendButton(): void {
    this._sendBtn.disabled = this._connectionState !== "connected";
    this._sendBtn.title =
      this._connectionState === "connected"
        ? ""
        : "Connect an agent first";
  }

  private _syncConnectButton(): void {
    const btn = this._connectBtn;
    if (!btn) {
      return;
    }
    const state = this._connectionState;
    btn.classList.toggle("jp-mod-connected", state === "connected");
    btn.classList.toggle("jp-mod-connecting", state === "connecting");
    btn.disabled = state === "connecting";
    if (state === "connected") {
      btn.textContent = "Connected";
      btn.title = "Disconnect the agent (keeps this chat open)";
    } else if (state === "connecting") {
      btn.textContent = "Connecting…";
      btn.title = "Starting the agent…";
    } else {
      btn.textContent = "Connect";
      btn.title = "Connect the selected agent";
    }
  }

  private _onConnectClick(): void {
    if (this._connectionState === "connecting") {
      return;
    }
    if (this._connectionState === "connected") {
      // Stay Connected until the server confirms stop (agent_status.stopped).
      this._ensureClient().stopAgent();
      return;
    }
    this._setConnectionState("connecting");
    this._ensureClient().startAgent();
  }

  protected onAfterAttach(): void {
    // Pick up the current Enter-to-send setting each time the chat opens.
    this._updatePlaceholder();
    // Connect on open so history can stream in; ACP autostart waits for history
    // (or a short fallback) so a slow unpack does not leave a blank chat.
    this._setLoadingConversation(true);
    void this._connectWithRestoredDefaults();
  }

  protected onAfterShow(msg: Message): void {
    super.onAfterShow(msg);
    // History may have arrived while this tab was hidden (zero layout height);
    // pin to the bottom once the panel is actually shown.
    if (this._scrollBottomPending) {
      this._scrollToBottomSoon();
    }
  }

  dispose(): void {
    this._setBusy(false);
    this._closeBackendMenu();
    if (this._autosaveTimer !== null) {
      window.clearTimeout(this._autosaveTimer);
      this._autosaveTimer = null;
    }
    if (this._connectTimer !== null) {
      window.clearTimeout(this._connectTimer);
      this._connectTimer = null;
    }
    if (this._searchRefreshTimer !== null) {
      window.clearTimeout(this._searchRefreshTimer);
      this._searchRefreshTimer = null;
    }
    if (this._autostartTimer !== null) {
      window.clearTimeout(this._autostartTimer);
      this._autostartTimer = null;
    }
    this._client?.close();
    this._client = null;
    super.dispose();
  }

  /** The chat's `.agent` file was renamed or moved in JupyterLab. */
  setAgentPath(path: string): void {
    if (path === this._agentPath) {
      return;
    }
    this._agentPath = path; // a reconnect opens the session with the new path
    this._client?.renameAgent(path);
  }

  /** Self-rescheduling autosave: every configured interval, if there is unsaved
   * activity, silently pack the chat to its `.agent`. Re-reads the interval each
   * cycle so a settings change takes effect without reconnecting. */
  private _scheduleAutosave(): void {
    if (this._autosaveTimer !== null) {
      window.clearTimeout(this._autosaveTimer);
    }
    const seconds = getAiDefaults().aiAutosaveInterval;
    this._autosaveTimer = window.setTimeout(() => {
      if (this._dirty && this._client) {
        this._dirty = false;
        this._client.save(true, this._queueForWire(), this._queueHold); // silent — no "Saved." note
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
          : "Click Send to send";
    this._input.placeholder = `${send}, @ file, or drop a cell / selection`;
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
    const typed = this._input.value.trim();
    const attached = this._formatAttachmentsForPrompt();
    const text = [attached, typed].filter(Boolean).join("\n\n");
    if (!text) {
      return;
    }
    if (this._connectionState !== "connected") {
      // Send is disabled in this state too (_syncSendButton) — this is the
      // Enter-key path, which the disabled attribute alone doesn't block.
      this._note("Connect an agent before sending a prompt.", "✗", true);
      return;
    }
    this._closeAtMenu();
    const refs = this._collectRefs(text);
    this._input.value = "";
    this._clearAttachments();
    // Queue mode: once busy, or once something is already waiting, every send
    // joins the queue — never jump an already-queued message's place in line.
    // Hold (`_queueHold`) is independent of that and of busy state: while on,
    // every send is parked, full stop.
    if (
      this._queueHold ||
      (getAiDefaults().queueMode && (this._busy || this._queue.length > 0))
    ) {
      this._enqueuePrompt(text, refs);
      return;
    }
    this._dispatchPrompt(text, refs);
  }

  /** Start a turn for `text`/`refs` right now: reset per-turn transcript state,
   * echo the user message, and prompt the agent. Shared by a direct Send, a
   * queued message sent "now", and the queue auto-advancing after a turn ends. */
  private _dispatchPrompt(text: string, refs: string[]): void {
    // Start a fresh turn: previous activities stay on screen (already finalized),
    // but a new turn gets its own group list and tool-row map.
    this._part = null;
    this._activity = null;
    this._turnActivities = [];
    this._assistantStampShown = false;
    // Tool-call ids are unique per session, but dropping last turn's rows keeps a
    // stray late event from rewriting a line far up the transcript.
    this._tools.clear();
    this._appendStamp("user");
    this._appendUser(text);
    this._dirty = true; // new user message to persist
    this._setBusy(true);
    this._ensureClient().prompt(text, refs);
  }

  /** If idle and something is waiting, start it. Called after a turn ends
   * (done/error), never after an explicit Stop — a manual stop should not look
   * like it jumped to the next queued message on its own. Suppressed while
   * Hold is on: a held queue is pure storage until "Send now" or Hold off. */
  private _maybeAdvanceQueue(): void {
    if (this._busy || this._queue.length === 0 || this._queueHold) {
      return;
    }
    const next = this._queue.shift()!;
    this._renderQueue();
    this._dispatchPrompt(next.text, next.refs);
  }

  private _enqueuePrompt(text: string, refs: string[]): void {
    this._queue.push({
      id: `q-${Date.now()}-${this._queue.length}`,
      text,
      refs,
      queuedAt: Date.now(),
    });
    this._dirty = true; // new queued item to persist
    this._renderQueue();
  }

  /** Pull a queued message back into the input to change it; it leaves the
   * queue (re-send it to queue it again). */
  private _editQueueItem(id: string): void {
    const idx = this._queue.findIndex((q) => q.id === id);
    if (idx === -1) {
      return;
    }
    const [item] = this._queue.splice(idx, 1);
    this._dirty = true; // queue shrank — persist
    this._renderQueue();
    this._input.value = item.text;
    this._updatePlaceholder();
    this._input.focus();
    const end = this._input.value.length;
    this._input.setSelectionRange(end, end);
  }

  private _removeQueueItem(id: string): void {
    this._queue = this._queue.filter((q) => q.id !== id);
    this._dirty = true;
    this._renderQueue();
  }

  /** Send a queued message right away: if the agent is idle, start it now;
   * if it is still busy, move it to the front so it runs next instead. */
  private _sendQueueItemNow(id: string): void {
    const idx = this._queue.findIndex((q) => q.id === id);
    if (idx === -1) {
      return;
    }
    const [item] = this._queue.splice(idx, 1);
    if (this._busy) {
      this._queue.unshift(item);
      this._dirty = true;
      this._renderQueue();
    } else {
      this._dirty = true;
      this._renderQueue();
      this._dispatchPrompt(item.text, item.refs);
    }
  }

  private _reorderQueue(fromId: string, toId: string): void {
    const fromIdx = this._queue.findIndex((q) => q.id === fromId);
    const toIdx = this._queue.findIndex((q) => q.id === toId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) {
      return;
    }
    const [item] = this._queue.splice(fromIdx, 1);
    this._queue.splice(toIdx, 0, item);
    this._dirty = true;
    this._renderQueue();
  }

  /** Pointer-based reorder, not native HTML5 drag-and-drop: a quick trackpad
   * gesture often never fires `dragstart` at all (observed in practice —
   * the row would just not move, with no error or feedback), where a
   * pointerdown/pointermove/pointerup sequence always fires. Same
   * window-level listener pattern as the Outline menu's drag handle and
   * resize handles (outlineMenuList.ts). Ignores a pointerdown that starts
   * on the edit/send-now/remove buttons, so clicking those still works. */
  private _onQueueRowPointerDown(ev: PointerEvent, id: string, row: HTMLElement): void {
    if (ev.button !== 0 || (ev.target as HTMLElement).closest(".jp-KuusiAi-queueActions")) {
      return;
    }
    ev.preventDefault();
    this._queueDragId = id;
    this._queueDragFromIndex = this._queue.findIndex((q) => q.id === id);
    this._queueDragStartY = ev.clientY;
    this._queueDragY = ev.clientY;
    this._queueDragStartScroll = this._queueEl.scrollTop;
    this._queueScrollFrame = window.requestAnimationFrame(this._autoScrollQueue);
    const gap = parseFloat(getComputedStyle(this._queueEl).rowGap || "0") || 0;
    this._queueSlotSize = row.offsetHeight + gap;
    this._queueEl.classList.add("is-reordering");
    row.classList.add("is-drag-source");
    window.addEventListener("pointermove", this._onQueueRowPointerMove);
    window.addEventListener("pointerup", this._onQueueRowPointerUp, { once: true });
    window.addEventListener("pointercancel", this._onQueueRowPointerCancel, { once: true });
  }

  private _queueDragDistance(clientY: number): number {
    return clientY - this._queueDragStartY + this._queueEl.scrollTop - this._queueDragStartScroll;
  }

  /** While a row is held at or past the top or bottom edge of a long queue,
   * scroll the list, faster the further past the edge. */
  private _autoScrollQueue = (): void => {
    if (!this._queueDragId) {
      return;
    }
    const box = this._queueEl.getBoundingClientRect();
    const y = this._queueDragY;
    const past = Math.min(y - (box.top + QUEUE_SCROLL_EDGE), 0) +
      Math.max(y - (box.bottom - QUEUE_SCROLL_EDGE), 0);
    const before = this._queueEl.scrollTop;
    this._queueEl.scrollTop = before + Math.sign(past) * Math.min(Math.ceil(Math.abs(past) / 4), 12);
    // Also catches a wheel scroll made mid-drag.
    this._updateQueueDrag();
    this._queueScrollFrame = window.requestAnimationFrame(this._autoScrollQueue);
  };

  private _updateQueueDrag(): void {
    this._moveQueueDragRow(this._queueDragY);
    const overItem = this._queue[this._queueDragTargetIndex(this._queueDragY)];
    if (overItem) {
      this._previewQueueReorder(overItem.id);
    }
  }

  /** Which slot the pointer is over, from how many row-heights it has moved
   * since pointerdown — not a hit-test against the row under the cursor,
   * which the preview's own `transform` shifting would otherwise throw off
   * mid-drag. */
  private _queueDragTargetIndex(clientY: number): number {
    const shift =
      this._queueSlotSize > 0
        ? Math.round(this._queueDragDistance(clientY) / this._queueSlotSize)
        : 0;
    return Math.min(Math.max(this._queueDragFromIndex + shift, 0), this._queue.length - 1);
  }

  private _detachQueueDragListeners(): void {
    window.removeEventListener("pointermove", this._onQueueRowPointerMove);
    window.removeEventListener("pointerup", this._onQueueRowPointerUp);
    window.removeEventListener("pointercancel", this._onQueueRowPointerCancel);
  }

  private _onQueueRowPointerMove = (ev: PointerEvent): void => {
    if (!this._queueDragId) {
      return;
    }
    this._queueDragY = ev.clientY;
    this._updateQueueDrag();
  };

  /** Keep the dragged row under the pointer, within the list: the other rows
   * slide over its old slot, so left there it would be hidden behind one. */
  private _moveQueueDragRow(clientY: number): void {
    const from = this._queueDragFromIndex;
    const dy = Math.min(
      Math.max(this._queueDragDistance(clientY), -from * this._queueSlotSize),
      (this._queue.length - 1 - from) * this._queueSlotSize,
    );
    const row = this._queueEl.querySelector<HTMLElement>(".is-drag-source");
    if (row) {
      row.style.transform = `translateY(${dy}px)`;
    }
  }

  private _onQueueRowPointerUp = (ev: PointerEvent): void => {
    this._detachQueueDragListeners();
    const fromId = this._queueDragId;
    this._queueDragId = null;
    if (fromId) {
      const toId = this._queue[this._queueDragTargetIndex(ev.clientY)]?.id;
      if (toId) {
        const scrollTop = this._queueEl.scrollTop;
        this._reorderQueue(fromId, toId);
        this._queueEl.scrollTop = scrollTop; // the rebuild must not jump to the top
      }
    }
    this._onQueueDragEnd();
  };

  /** Pointer capture lost mid-drag (e.g. a touch interrupted) — same
   * cleanup as pointerup, but never commits a reorder. */
  private _onQueueRowPointerCancel = (): void => {
    this._detachQueueDragListeners();
    this._queueDragId = null;
    this._onQueueDragEnd();
  };

  /** Shift every row between the dragged item's original slot and the
   * hovered row by one slot, via `transform: translateY(...)` — the
   * surrounding `.is-reordering` CSS class (added in `_onQueueRowPointerDown`)
   * gives `.jp-KuusiAi-queueItem` a `transition: transform`, so this plain
   * style write animates for free. `_queue` itself is untouched until drop —
   * this is preview-only, exactly the Mind Map node drag's technique. */
  private _previewQueueReorder(overId: string): void {
    const fromIndex = this._queueDragFromIndex;
    const toIndex = this._queue.findIndex((q) => q.id === overId);
    if (fromIndex === -1 || toIndex === -1) {
      return;
    }
    this._queueEl
      .querySelectorAll<HTMLElement>(".jp-KuusiAi-queueItem")
      .forEach((row) => {
        const id = row.dataset.queueId;
        const index = this._queue.findIndex((q) => q.id === id);
        if (id === this._queueDragId) {
          return; // follows the pointer — see _moveQueueDragRow
        }
        if (index === -1) {
          row.style.transform = "";
          return;
        }
        let shift = 0;
        if (toIndex > fromIndex && index > fromIndex && index <= toIndex) {
          shift = -this._queueSlotSize; // slides up to fill the gap left behind
        } else if (toIndex < fromIndex && index < fromIndex && index >= toIndex) {
          shift = this._queueSlotSize; // slides down to open a gap ahead
        }
        row.style.transform = shift === 0 ? "" : `translateY(${shift}px)`;
      });
  }

  /** Always runs after a pointerup or pointercancel, reorder committed or
   * not — the one place that undoes `_onQueueRowPointerDown`'s setup
   * regardless of how the drag ended, same role as the Mind Map drag's
   * `clearUi()`. A committed reorder already rebuilt the rows via
   * `_renderQueue()`, so this is a no-op on them; a cancelled or no-op drag
   * still has the live, offset rows and needs this to snap them back. */
  private _onQueueDragEnd(): void {
    if (this._queueScrollFrame !== null) {
      window.cancelAnimationFrame(this._queueScrollFrame);
      this._queueScrollFrame = null;
    }
    this._queueDragId = null;
    this._queueDragFromIndex = -1;
    this._queueSlotSize = 0;
    this._queueEl.classList.remove("is-reordering");
    this._queueEl.querySelectorAll<HTMLElement>(".jp-KuusiAi-queueItem").forEach((row) => {
      row.style.transform = "";
      row.classList.remove("is-drag-source");
    });
  }

  private _makeQueueButton(
    glyph: string,
    title: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "jp-KuusiAi-queueBtn";
    btn.textContent = glyph;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onClick();
    });
    return btn;
  }

  /** One line per queued message: order, a single-line ellipsized preview,
   * relative age, and edit / send-now / remove buttons. Drag to reorder.
   * Also refreshes the Queue card's "Queue (N)" badge. */
  private _renderQueue(): void {
    this._queueEl.replaceChildren();
    this._queueEl.hidden = this._queue.length === 0;
    if (this._queue.length > 0) {
      this._queueBadge.hidden = false;
      this._queueBadge.textContent = String(this._queue.length);
    } else {
      this._queueBadge.hidden = true;
    }
    this._queue.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "jp-KuusiAi-queueItem";
      row.dataset.queueId = item.id;
      row.addEventListener("pointerdown", (ev) =>
        this._onQueueRowPointerDown(ev, item.id, row),
      );

      const order = document.createElement("span");
      order.className = "jp-KuusiAi-queueOrder";
      order.textContent = String(index + 1);

      const label = document.createElement("span");
      label.className = "jp-KuusiAi-queueLabel";
      label.textContent = item.text.replace(/\s+/g, " ").trim();
      label.title = item.text;

      const age = document.createElement("span");
      age.className = "jp-KuusiAi-queueAge";
      age.textContent = formatQueueAge(item.queuedAt);
      age.title = new Date(item.queuedAt).toLocaleString();

      const actions = document.createElement("span");
      actions.className = "jp-KuusiAi-queueActions";
      actions.append(
        this._makeQueueButton("✎", "Edit", () => this._editQueueItem(item.id)),
        this._makeQueueButton("↵", "Send now", () => this._sendQueueItemNow(item.id)),
        this._makeQueueButton("×", "Remove", () => this._removeQueueItem(item.id)),
      );

      row.append(order, label, age, actions);
      this._queueEl.append(row);
    });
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

  // --- drag-drop (file browser / notebook cells / text selection) -------- //
  private _luminoDroppable(e: LuminoDragEvent): boolean {
    return (
      !!e.mimeData &&
      (e.mimeData.hasData(CONTENTS_MIME) ||
        e.mimeData.hasData(JUPYTER_CELL_MIME) ||
        e.mimeData.hasData("text/plain"))
    );
  }

  private _onDragOver(ev: Event): void {
    const e = ev as LuminoDragEvent;
    if (!this._luminoDroppable(e)) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    // Must echo a *supported* action. The file browser only advertises `move`;
    // rewriting that to `copy` makes Lumino treat the drop as `none`. We still
    // only read paths / text — we never ask the browser to relocate files.
    e.dropAction = e.proposedAction;
    this._inputBar.classList.add("jp-mod-dropTarget");
  }

  private _onDragLeave(ev: Event): void {
    const e = ev as LuminoDragEvent;
    if (!this._luminoDroppable(e)) {
      return;
    }
    this._inputBar.classList.remove("jp-mod-dropTarget");
  }

  private _onDrop(ev: Event): void {
    const e = ev as LuminoDragEvent;
    this._inputBar.classList.remove("jp-mod-dropTarget");
    if (!this._luminoDroppable(e)) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();

    // File browser: insert @path tokens into the textarea (existing behaviour).
    if (e.mimeData.hasData(CONTENTS_MIME)) {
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
      return;
    }

    // Notebook cell (or any Lumino drag that carries plain text): attach the
    // snippet and auto-@ the active document.
    const body = String(e.mimeData.getData("text/plain") ?? "");
    if (!body.trim()) {
      return;
    }
    const kind = e.mimeData.hasData(JUPYTER_CELL_MIME) ? "cell" : "text";
    this._addAttachment({
      body,
      path: this._docTracker.activePath()?.replace(/^\/+/, "") ?? "",
      kind,
    });
    this._input.focus();
  }

  private _onNativeDragOver(ev: DragEvent): void {
    // A queue row reorder is pointer-based, not a native drag (see
    // _onQueueRowPointerDown), so this guard should never matter in
    // practice — kept defensively so the bar can never flash its "drop a
    // file here" outline while `_queueDragId` happens to be set.
    if (this._queueDragId) {
      return;
    }
    const types = ev.dataTransfer?.types;
    if (!types || !Array.from(types).includes("text/plain")) {
      return;
    }
    ev.preventDefault();
    if (ev.dataTransfer) {
      ev.dataTransfer.dropEffect = "copy";
    }
    this._inputBar.classList.add("jp-mod-dropTarget");
  }

  private _onNativeDragLeave(ev: DragEvent): void {
    if (ev.currentTarget instanceof Node && ev.relatedTarget instanceof Node) {
      if (ev.currentTarget.contains(ev.relatedTarget)) {
        return;
      }
    }
    this._inputBar.classList.remove("jp-mod-dropTarget");
  }

  private _onNativeDrop(ev: DragEvent): void {
    this._inputBar.classList.remove("jp-mod-dropTarget");
    // Same reorder-drag guard as `_onNativeDragOver` — a queue row dropped
    // outside a row (a gap, or anywhere else in the bar) must not become a
    // bogus attachment whose body is the row's internal id.
    if (this._queueDragId) {
      return;
    }
    const body = ev.dataTransfer?.getData("text/plain") ?? "";
    if (!body.trim()) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    this._addAttachment({
      body,
      path: this._docTracker.activePath()?.replace(/^\/+/, "") ?? "",
      kind: "selection",
    });
    this._input.focus();
  }

  private _addAttachment(
    partial: Omit<PromptAttachment, "id">,
  ): void {
    this._attachments.push({
      id: `att-${Date.now()}-${this._attachments.length}`,
      ...partial,
    });
    this._renderAttachments();
  }

  private _clearAttachments(): void {
    this._attachments = [];
    this._renderAttachments();
  }

  private _removeAttachment(id: string): void {
    this._attachments = this._attachments.filter((a) => a.id !== id);
    this._renderAttachments();
  }

  private _renderAttachments(): void {
    this._attachmentsEl.replaceChildren();
    this._attachmentsEl.hidden = this._attachments.length === 0;
    for (const att of this._attachments) {
      const chip = document.createElement("div");
      chip.className = "jp-KuusiAi-attachment";
      chip.dataset.kind = att.kind;

      const head = document.createElement("div");
      head.className = "jp-KuusiAi-attachmentHead";
      const label = document.createElement("span");
      label.className = "jp-KuusiAi-attachmentLabel";
      if (att.path) {
        label.textContent = `@${att.path}`;
      } else if (att.kind === "cell") {
        label.textContent = "Notebook cell";
      } else {
        label.textContent = "Selection";
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "jp-KuusiAi-attachmentRemove";
      remove.textContent = "×";
      remove.title = "Remove attachment";
      remove.setAttribute("aria-label", "Remove attachment");
      remove.addEventListener("click", () => this._removeAttachment(att.id));
      head.append(label, remove);

      const preview = document.createElement("pre");
      preview.className = "jp-KuusiAi-attachmentPreview";
      preview.textContent = previewAttachmentBody(att.body);

      chip.append(head, preview);
      this._attachmentsEl.append(chip);
    }
  }

  /** Expand attachments into the prompt text: auto-@ path + fenced full body. */
  private _formatAttachmentsForPrompt(): string {
    return this._attachments
      .map((att) => {
        const parts: string[] = [];
        if (att.path) {
          parts.push(`@${att.path}`);
        }
        parts.push("```", att.body.replace(/\n$/, ""), "```");
        return parts.join("\n");
      })
      .join("\n\n");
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

  /** Peek this `.agent` file's manifest (backend id + model it last used)
   * before the chat websocket connects at all — switching backend *after*
   * connecting would reset the transcript (see `switchBackend`), so this has
   * to land before the first `_ensureClient()`. Never throws: any failure
   * (no file yet, route missing, bad JSON) just means "nothing to restore". */
  private async _fetchManifestDefaults(): Promise<ManifestDefaults | null> {
    if (!this._agentPath) {
      return null;
    }
    try {
      const settings = ServerConnection.makeSettings();
      const url =
        URLExt.join(settings.baseUrl, "kuusi-ai", "manifest") +
        `?agent=${encodeURIComponent(this._agentPath)}`;
      const response = await ServerConnection.makeRequest(url, {}, settings);
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as { agent_id?: string; model?: string };
      return { agentId: data.agent_id, model: data.model };
    } catch {
      return null;
    }
  }

  /** First connect of this widget: wait a short, bounded time for the
   * manifest peek so the websocket opens on the backend this chat last used,
   * then remember any stored model for `_applyDefaultModel` once `config`
   * arrives. Falls back to the global default agent if the peek is slow,
   * empty, or this is a brand-new `.agent`. */
  private async _connectWithRestoredDefaults(): Promise<void> {
    const restored = await Promise.race<ManifestDefaults | null>([
      this._manifestPeek,
      new Promise((resolve) =>
        window.setTimeout(() => resolve(null), MANIFEST_PEEK_TIMEOUT_MS),
      ),
    ]);
    if (
      restored?.agentId &&
      isKnownBackend(restored.agentId) &&
      !this._client
    ) {
      this._agentId = restored.agentId;
      this._renderBackendButton();
    }
    if (restored?.model) {
      this._pendingDefaultModel = restored.model;
    }
    this._ensureClient();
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
      // Defer ACP spawn until history has arrived (or fallback below). Starting
      // the agent first made opens wait on load_session while the log stayed empty.
      this._pendingAutostart = true;
      if (this._autostartTimer !== null) {
        window.clearTimeout(this._autostartTimer);
      }
      this._autostartTimer = window.setTimeout(() => {
        this._autostartTimer = null;
        this._maybeAutostartAgent();
      }, 500);
      // Prime the file list for @-mention autocomplete and drag-drop validation.
      this._client.listWorkspace();
      this._scheduleAutosave();
    }
    return this._client;
  }

  /** Spawn the ACP agent once — after history if possible, else after the timer. */
  private _maybeAutostartAgent(): void {
    if (!this._pendingAutostart || !this._client) {
      return;
    }
    this._pendingAutostart = false;
    if (this._autostartTimer !== null) {
      window.clearTimeout(this._autostartTimer);
      this._autostartTimer = null;
    }
    if (this._connectionState === "idle") {
      this._setConnectionState("connecting");
    }
    this._client.startAgent();
  }

  private _setLoadingConversation(loading: boolean): void {
    const el = this._emptyEl?.querySelector(
      ".jp-KuusiAi-emptyLoading",
    ) as HTMLElement | null;
    if (el) {
      el.hidden = !loading;
    }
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
        // Only how full the context window is; token totals and cost are noise.
        this._renderUsage(event.used, event.size);
        break;
      case "config":
        this._renderControls(event.config_options);
        this._applyDefaultMode();
        this._applyDefaultModel();
        break;
      case "commands":
        this._renderSkills(event.commands);
        break;
      case "history":
        this._setLoadingConversation(false);
        this._renderHistory(event.messages);
        // Start ACP after the transcript is on screen (not before unpack finishes).
        this._maybeAutostartAgent();
        break;
      case "saved":
        if (!event.silent) {
          this._note("Saved.", "✓");
        }
        break;
      case "queue": {
        // Restored from the .agent's environment/queue.json on open. A file
        // saved before this feature existed never sends this event — the
        // constructor's empty queue / Hold-off defaults simply stand.
        const items = Array.isArray(event.items) ? event.items : [];
        this._queue = items
          .filter((raw): raw is Record<string, unknown> => !!raw && typeof raw === "object")
          .map((raw) => ({
            id: typeof raw.id === "string" ? raw.id : `q-${Date.now()}-${Math.random()}`,
            text: typeof raw.text === "string" ? raw.text : "",
            refs: Array.isArray(raw.refs) ? raw.refs.map(String) : [],
            queuedAt:
              typeof raw.queued_at === "number" && Number.isFinite(raw.queued_at)
                ? raw.queued_at
                : Date.now(),
          }))
          .filter((item) => item.text.length > 0);
        this._renderQueue();
        this._applyQueueHold(event.hold === true);
        break;
      }
      case "workspace_files":
        this._workspaceFiles = Array.isArray(event.files)
          ? (event.files as unknown[]).map(String)
          : [];
        break;
      case "modes":
        // The agent's real ACP session modes (Auto / Manual / Plan / …), sent
        // once on connect — see `_renderModeControl` and acp_bridge.py's
        // `_modes_to_dict`. Not the same as the "mode" event below.
        this._renderModeControl(event);
        this._applyDefaultMode();
        break;
      case "mode": {
        // A live `CurrentModeUpdate` — the agent switched its own mode (e.g.
        // a slash command), reflect it without resending the change.
        const select = this._selects.get("mode");
        if (select && typeof event.current_mode_id === "string") {
          select.value = event.current_mode_id;
          this._updateDrawerMeta();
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
        this._maybeAdvanceQueue();
        break;
      case "error":
        this._endTurn();
        this._setBusy(false);
        this._maybeAdvanceQueue();
        this._note(String(event.message ?? "error"), "✗", true);
        break;
      case "agent_status":
        this._setLoadingConversation(false);
        if (event.available === true) {
          this._setAgentBanner(null);
          this._setConnectionState("connected");
          if (markAgentVerified(this._agentId)) {
            this._verifiedAgents = readVerifiedAgents();
          }
          this._renderBackendButton();
        } else if (event.stopped === true) {
          // Intentional disconnect or server-side soft failure — Connect, no PATH banner.
          this._setAgentBanner(null);
          this._setBusy(false);
          this._modesEl.replaceChildren();
          this._controlsEl.replaceChildren();
          this._selects.clear();
          this._hasRealModes = false;
          this._sessionEmptyEl.hidden = false;
          this._defaultsApplied = false;
          this._modelDefaultApplied = false;
          this._updateDrawerMeta();
          this._setConnectionState("idle");
          if (typeof event.message === "string" && event.message.trim()) {
            this._note(event.message, "✗", true);
          }
        } else {
          this._setAgentBanner(String(event.binary ?? this._agentId));
          this._setConnectionState("idle");
        }
        break;
      case "socket_closed":
      case "socket_error":
        // The underlying WebSocket is dead (or never opened) — drop the client so the
        // next Connect click builds a fresh socket instead of queuing onto a closed one.
        this._client?.close();
        this._client = null;
        this._pendingAutostart = false;
        if (this._autostartTimer !== null) {
          window.clearTimeout(this._autostartTimer);
          this._autostartTimer = null;
        }
        if (this._connectionState === "connecting" || this._connectionState === "connected") {
          this._setConnectionState("idle");
          this._setBusy(false);
          if (event.type === "socket_closed" && event.was_open !== true) {
            this._note(
              "Could not reach the Kuusi AI server route (/kuusi-ai/session). " +
                "The server needs Python 3.10+ with agent-client-protocol installed — then restart JupyterLab.",
              "✗",
              true,
            );
          }
        }
        break;
      // "session" / "socket_open" need no DOM change
      default:
        break;
    }
    this._scroll();
  }

  // --- transcript -------------------------------------------------------- //
  private _hideEmpty(): void {
    if (this._emptyEl) {
      this._emptyEl.hidden = true;
    }
  }

  private _appendUser(text: string, at: number | undefined = Date.now() / 1000): void {
    this._hideEmpty();
    const el = document.createElement("div");
    el.className = "jp-KuusiAi-msg jp-KuusiAi-user";
    renderUserMessageBody(el, text);
    this._log.append(el, this._makeUserActions(text));
    this._promptOutline.push({ el, text, at });
    this._renderOutlineList();
    this._renderActivityList();
    this._scroll(true);
  }

  /** Copy / Edit row under a sent prompt. */
  private _makeUserActions(text: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "jp-KuusiAi-userActions";
    const make = (glyph: string, title: string): HTMLButtonElement => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "jp-KuusiAi-userBtn";
      btn.textContent = glyph;
      btn.title = title;
      btn.setAttribute("aria-label", title);
      row.append(btn);
      return btn;
    };
    const copy = make("⧉", "Copy this prompt");
    copy.addEventListener("click", () => void this._copyText(text, copy));
    make("✎", "Edit and send again").addEventListener("click", () =>
      this._reusePrompt(text),
    );
    return row;
  }

  /** Put a sent prompt back into the input to change and send as a new one; the
   * transcript is left as it is. A draft already being typed is kept above it. */
  private _reusePrompt(text: string): void {
    const draft = this._input.value.trimEnd();
    this._input.value = draft ? `${draft}\n\n${text}` : text;
    this._input.focus();
    const end = this._input.value.length;
    this._input.setSelectionRange(end, end);
  }

  /** Small gray date+time above a user message or the start of an AI reply.
   * Visibility is toggled by Kuusi AI settings (`aiShowTimestamps`). */
  private _appendStamp(
    kind: "user" | "assistant",
    at?: number,
  ): void {
    const seconds = at ?? Date.now() / 1000;
    const text = formatAiTimestamp(seconds);
    if (!text) {
      return;
    }
    this._hideEmpty();
    const el = document.createElement("div");
    el.className = `jp-KuusiAi-time jp-KuusiAi-time-${kind}`;
    el.textContent = text;
    this._log.append(el);
  }

  private _maybeStampAssistant(at?: number): void {
    if (this._assistantStampShown) {
      return;
    }
    this._assistantStampShown = true;
    this._appendStamp("assistant", at);
  }

  // --- activity group (thinking + tool calls) ---------------------------- //
  /** The open activity group for this run of activities, creating one if needed. */
  private _ensureActivity(at?: number): ActivityGroup {
    if (this._activity) {
      return this._activity;
    }
    this._maybeStampAssistant(at);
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

  private _newTextPart(at?: number): TextPart {
    this._maybeStampAssistant(at);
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

  private _makeBlockBtn(
    kind: "insert" | "copy" | "source",
    glyph: string,
    title: string,
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `jp-KuusiAi-blockBtn jp-KuusiAi-${kind}`;
    btn.textContent = glyph;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    return btn;
  }

  private _appendBlock(
    host: HTMLElement,
    block: Block,
    paintWaiters?: Promise<void>[],
  ): RenderedBlock {
    const wrap = document.createElement("div");
    wrap.className = `jp-KuusiAi-block jp-KuusiAi-block-${block.type}`;

    const actions = document.createElement("div");
    actions.className = "jp-KuusiAi-blockActions";
    const insert = this._makeBlockBtn("insert", "+", INSERT_TITLE);
    const copy = this._makeBlockBtn("copy", "⧉", COPY_TITLE);
    const source = this._makeBlockBtn("source", "‹›", SOURCE_TITLE);
    source.setAttribute("aria-pressed", "false");
    actions.append(insert, copy, source);

    const body = document.createElement("div");
    body.className = "jp-KuusiAi-blockBody";

    wrap.append(actions, body);
    host.append(wrap);

    const rendered: RenderedBlock = {
      raw: block.raw,
      wrap,
      body,
      seq: 0,
      showingSource: false,
      sourceBtn: source,
    };
    // Read `rendered.raw` at click time: a streaming block's source keeps growing.
    insert.addEventListener("click", () => this._insertBlock(rendered, insert));
    copy.addEventListener("click", () => void this._copyText(rendered.raw, copy));
    source.addEventListener("click", () => this._toggleBlockSource(rendered));
    const painted = this._paintBlock(rendered, block.raw);
    paintWaiters?.push(painted);
    return rendered;
  }

  private _paintBlock(rendered: RenderedBlock, markdown: string): Promise<void> {
    const seq = rendered.seq + 1;
    rendered.seq = seq;
    if (rendered.showingSource) {
      this._showBlockSource(rendered);
      return Promise.resolve();
    }
    return this._renderBlockBody(rendered, markdown, seq);
  }

  private _showBlockSource(rendered: RenderedBlock): void {
    const pre = document.createElement("pre");
    pre.className = "jp-KuusiAi-blockSource";
    pre.textContent = rendered.raw;
    rendered.body.replaceChildren(pre);
    rendered.sourceBtn.classList.add("is-active");
    rendered.sourceBtn.setAttribute("aria-pressed", "true");
    rendered.sourceBtn.title = SOURCE_TITLE_ON;
    rendered.sourceBtn.setAttribute("aria-label", SOURCE_TITLE_ON);
    this._scheduleSearchRefresh();
  }

  private _toggleBlockSource(rendered: RenderedBlock): void {
    rendered.showingSource = !rendered.showingSource;
    if (rendered.showingSource) {
      this._showBlockSource(rendered);
      return;
    }
    rendered.sourceBtn.classList.remove("is-active");
    rendered.sourceBtn.setAttribute("aria-pressed", "false");
    rendered.sourceBtn.title = SOURCE_TITLE;
    rendered.sourceBtn.setAttribute("aria-label", SOURCE_TITLE);
    this._paintBlock(rendered, rendered.raw);
  }

  /** Put `text` on the clipboard and flash the result on `button`. */
  private async _copyText(
    text: string,
    button: HTMLButtonElement,
  ): Promise<void> {
    const title = button.title;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "✓";
      window.setTimeout(() => {
        button.textContent = "⧉";
      }, 800);
    } catch {
      button.textContent = "!";
      button.title = "Could not copy — check clipboard permission";
      window.setTimeout(() => {
        button.textContent = "⧉";
        button.title = title;
      }, 1500);
    }
  }

  /** Render a block's Markdown (incl. $…$ / $$…$$ math) via JupyterLab's
   * rendermime markdown renderer (MathJax), matching how notebooks render. */
  private async _renderBlockBody(
    rendered: RenderedBlock,
    markdown: string,
    seq: number,
  ): Promise<void> {
    if (rendered.showingSource) {
      if (rendered.seq === seq) {
        this._showBlockSource(rendered);
      }
      return;
    }
    try {
      const renderer = this._rendermime.createRenderer(MARKDOWN_MIME);
      // Display-only repair for bold next to CJK punctuation; `raw` is not changed.
      const model = this._rendermime.createModel({
        data: { [MARKDOWN_MIME]: fixCjkEmphasis(markdown) },
      });
      await renderer.renderModel(model);
      if (rendered.seq !== seq || rendered.showingSource) {
        renderer.dispose(); // a newer delta already repainted this block
        if (rendered.showingSource && rendered.seq === seq) {
          this._showBlockSource(rendered);
        }
        return;
      }
      // The renderer widget is never attached, so trigger math typesetting manually.
      MessageLoop.sendMessage(renderer, Widget.Msg.AfterAttach);
      rendered.body.replaceChildren(renderer.node);
      this._scheduleSearchRefresh();
    } catch {
      if (rendered.seq === seq && !rendered.showingSource) {
        rendered.body.textContent = markdown; // never break the chat on a render error
      }
    }
  }

  private _insertBlock(
    rendered: RenderedBlock,
    button: HTMLButtonElement,
  ): void {
    const target = this._docTracker.insert(rendered.raw);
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
    const isNew = !row.title.textContent;
    if (title) {
      row.title.textContent = title;
    } else if (!row.title.textContent) {
      row.title.textContent = "tool";
    }
    if (isNew) {
      this._pushActivity(row.title.textContent || "tool");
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
    const paintWaiters: Promise<void>[] = [];
    this._scrollBottomPending = true;
    for (const m of messages) {
      const role = String(m.role ?? "");
      const content = (m.content ?? {}) as Record<string, unknown>;
      const text = String(content.text ?? "");
      const thinking = String(content.thinking ?? "");
      const at = readMessageTimestamp(m);
      if (!text && !thinking) {
        continue;
      }
      if (role === "user") {
        this._assistantStampShown = false;
        this._appendStamp("user", at);
        this._appendUser(text, at);
        continue;
      }
      if (role !== "assistant") {
        continue;
      }
      // Saved with each reply: the last one seen is where the chat left off.
      const usage = m.usage as { used?: unknown; size?: unknown } | undefined;
      this._renderUsage(usage?.used, usage?.size);
      this._assistantStampShown = false;
      if (thinking.trim()) {
        const group = this._ensureActivity(at);
        const tb = document.createElement("div");
        tb.className = "jp-KuusiAi-thought";
        tb.textContent = thinking;
        group.body.append(tb);
        this._finalizeGroupLabel(group);
        group.el.open = false; // replayed history is collapsed
        this._activity = null;
      }
      if (text) {
        const part = this._newTextPart(at);
        this._part = null;
        for (const block of parseAIBlocks(text)) {
          part.blocks.push(this._appendBlock(part.el, block, paintWaiters));
        }
      }
    }
    // Scroll now (stub heights) and again after Markdown/MathJax finishes —
    // otherwise a long .agent opens stuck near the top.
    this._scrollToBottomSoon();
    void Promise.all(paintWaiters).then(() => {
      this._scrollToBottomSoon();
      // If the tab is still hidden, keep the flag so onAfterShow can pin once.
      if (this.isVisible) {
        this._scrollBottomPending = false;
      }
    });
    this._scheduleSearchRefresh();
  }

  private _renderControls(raw: unknown): void {
    const options = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
    this._controlsEl.replaceChildren();
    // The real-mode select (built separately by `_renderModeControl`, in its
    // own `_modesEl`) shares this map so `_updateDrawerMeta`/`DRAWER_META_IDS`
    // can find it under "mode" — preserve that entry across the clear instead
    // of dropping it, there is nothing here to rebuild it from.
    const modeSelect = this._hasRealModes ? this._selects.get("mode") : undefined;
    this._selects.clear();
    if (modeSelect) {
      this._selects.set("mode", modeSelect);
    }
    for (const opt of options) {
      const id = String(opt.id ?? "");
      // Likewise: an agent's config option tagged "mode" is redundant (and
      // would conflict) with the real session mode above, once one exists.
      if (id === "mode" && this._hasRealModes) {
        continue;
      }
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
        this._updateDrawerMeta();
      });

      wrap.append(select);
      this._controlsEl.append(wrap);
      this._selects.set(id, select);
    }
    this._sessionEmptyEl.hidden = this._selects.size > 0;
    this._updateDrawerMeta();
  }

  /** Build (or refresh) the "mode" select from the agent's real ACP session
   * modes — the dedicated `session/set_mode` RPC an "Auto"-style permission
   * posture switch like Cursor's actually lives behind, as opposed to the
   * generic `set_config_option` mechanism `_renderControls` uses for
   * everything else (model, effort, …). Lives in its own `_modesEl`, never
   * touched by `_renderControls`'s clear-and-rebuild, so the two can each
   * refresh independently (a live `ConfigOptionUpdate` must not wipe this
   * out, and vice versa). */
  private _renderModeControl(event: AiEvent): void {
    const availableModes = Array.isArray(event.available_modes)
      ? (event.available_modes as Array<Record<string, unknown>>)
      : [];
    if (availableModes.length === 0) {
      return;
    }
    this._hasRealModes = true;
    let select = this._selects.get("mode");
    if (!select) {
      const wrap = document.createElement("label");
      wrap.className = "jp-KuusiAi-control";
      wrap.textContent = "Mode: ";
      select = document.createElement("select");
      select.addEventListener("change", () => {
        this._client?.setSessionMode(select!.value);
        this._updateDrawerMeta();
      });
      wrap.append(select);
      this._modesEl.append(wrap);
      this._selects.set("mode", select);
    } else {
      select.replaceChildren();
    }
    for (const m of availableModes) {
      const o = document.createElement("option");
      o.value = String(m.id ?? "");
      o.textContent = String(m.name ?? m.id ?? "");
      select.append(o);
    }
    if (typeof event.current_mode_id === "string") {
      select.value = event.current_mode_id;
    }
    this._sessionEmptyEl.hidden = this._selects.size > 0;
    this._updateDrawerMeta();
  }

  /** Set the mode select to the user's default once, on the first config/modes
   * event. */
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
    // ids cover several backends (default/plan/acceptEdits/auto/bypassPermissions);
    // another backend may advertise a different subset, so pushing an id it does
    // not have would be rejected (or, before this existed, silently no-op'd).
    const known = Array.from(select.options).some((o) => o.value === mode);
    if (known && select.value !== mode) {
      select.value = mode;
      if (this._hasRealModes) {
        this._client?.setSessionMode(mode);
      } else {
        this._client?.setConfigOption("mode", mode);
      }
      this._updateDrawerMeta();
    }
  }

  /** Set the model select to what this `.agent` file last used (from the
   * manifest peek — see `_connectWithRestoredDefaults`), once per session. No
   * global "default model" setting exists, so there is nothing to fall back
   * to beyond whatever the agent itself advertises as current. */
  private _applyDefaultModel(): void {
    if (this._modelDefaultApplied) {
      return;
    }
    this._modelDefaultApplied = true;
    const model = this._pendingDefaultModel;
    const select = this._selects.get("model");
    if (!model || !select) {
      return;
    }
    const known = Array.from(select.options).some((o) => o.value === model);
    if (known && select.value !== model) {
      select.value = model;
      this._client?.setConfigOption("model", model);
      this._updateDrawerMeta();
    }
  }

  // --- status line ------------------------------------------------------- //
  /** A spinner + elapsed time that rewrites one line, the way a terminal does. */
  private _setBusy(on: boolean): void {
    if (on === this._busy) {
      return;
    }
    this._busy = on;
    this.node.classList.toggle("jp-mod-busy", on);
    // The single button is Stop while a turn runs; idle it reads Send, or
    // Queue while Hold is on (sending would park it, not dispatch it).
    this._sendBtn.textContent = on ? "Stop" : this._queueHold ? "Queue" : "Send";
    this._sendBtn.classList.toggle("jp-mod-stop", on);
    this._sendBtn.classList.toggle("jp-mod-queue", !on && this._queueHold);
    if (this._timer !== null) {
      window.clearInterval(this._timer);
      this._timer = null;
    }
    if (!on) {
      this._syncStatusText();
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
    this._statusEl.textContent = `${glyph} Working… (${seconds}s)`;
  }

  private _note(text: string, mark = "·", isError = false): void {
    this._hideEmpty();
    const el = document.createElement("div");
    el.className = isError ? "jp-KuusiAi-note jp-mod-error" : "jp-KuusiAi-note";
    el.dataset.mark = mark;
    el.textContent = text;
    this._log.append(el);
  }

  /** Show or hide the boxed “agent missing” notice above the input bar.
   * Pass `null` / empty to hide; otherwise `binary` is the executable name. */
  private _setAgentBanner(binary: string | null): void {
    if (!binary) {
      this._agentBanner.hidden = true;
      this._agentBanner.replaceChildren();
      return;
    }
    const label = backendLabel(this._agentId);
    const text = document.createElement("span");
    text.className = "jp-KuusiAi-agentBanner-text";
    text.textContent =
      `${label} (${binary}) was not found on PATH. ` +
      `Install it, ensure it is on PATH, and sign in — or switch agent.`;
    const actions = document.createElement("span");
    actions.className = "jp-KuusiAi-agentBanner-actions";

    const switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.className = "jp-KuusiAi-agentBanner-switch";
    switchBtn.textContent = "Switch agent";
    switchBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._openBackendMenu();
    });
    actions.appendChild(switchBtn);

    if (this._openAgentGuide) {
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "jp-KuusiAi-agentBanner-switch";
      addBtn.textContent = "Add agent";
      addBtn.title = "How to install Claude, Cursor, Antigravity, Codex, GitHub Copilot, or OpenCode for Kuusi AI";
      addBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this._openAgentGuide?.(this._agentId);
      });
      actions.appendChild(addBtn);
    }

    this._agentBanner.replaceChildren(text, actions);
    this._agentBanner.hidden = false;
  }

  /** Follow the stream only while the user is already at the bottom. */
  private _scroll(force = false): void {
    const log = this._log;
    const distance = log.scrollHeight - log.scrollTop - log.clientHeight;
    if (force || distance < FOLLOW_SLACK) {
      log.scrollTop = log.scrollHeight;
    }
    this._updateScrollBottomButton();
  }

  /** Force-scroll after layout ticks (DOM height often settles one frame late). */
  private _scrollToBottomSoon(): void {
    this._scroll(true);
    requestAnimationFrame(() => {
      this._scroll(true);
      requestAnimationFrame(() => this._scroll(true));
    });
  }

  /** Show the floating "scroll to bottom" button once the user has scrolled
   * away from the bottom (manually, or by reading back through history while
   * a reply streams in below). Also runs on every `_log` scroll event, for
   * manual scrolling that isn't driven by new content arriving. */
  private _updateScrollBottomButton(): void {
    const log = this._log;
    const distance = log.scrollHeight - log.scrollTop - log.clientHeight;
    this._scrollBottomBtn.hidden = distance < FOLLOW_SLACK;
  }
}
