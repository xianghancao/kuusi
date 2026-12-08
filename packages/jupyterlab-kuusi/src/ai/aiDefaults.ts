// Persistent Kuusi AI defaults for new chats, populated from settings by the
// DefaultOpenersManager and read by the chat widget on connect.

import { DEFAULT_AI_BACKEND, isKnownBackend } from "./aiBackends";

/** How a prompt is sent from the input: by Enter, by Cmd/Ctrl+Enter, or only by
 * clicking the Send button (the default). */
export type AiSendMode = "enter" | "modEnter" | "button";

export const AI_SEND_MODES: readonly AiSendMode[] = ["enter", "modEnter", "button"];

/** Whether a finished turn's activity group auto-collapses or stays expanded. */
export type AiActivityCollapse = "auto" | "expanded";

export const AI_ACTIVITY_COLLAPSE: readonly AiActivityCollapse[] = ["auto", "expanded"];

export interface AiDefaults {
  /** Which ACP agent backend a new chat starts on (a known backend id). */
  agent: string;
  /** Permission mode a new chat starts in (ACP mode id). */
  mode: string;
  /** Which keystroke (if any) sends the prompt. */
  sendMode: AiSendMode;
  /** Whether finished activities auto-collapse. */
  activityCollapse: AiActivityCollapse;
  /** Seconds between automatic saves of the chat to its `.agent` (10–60). This is
   * the AI chat's own autosave, independent of the notebook/Markdown docmanager
   * autosave interval. */
  aiAutosaveInterval: number;
  /** When on, a prompt sent while the agent is still working (or while a queue
   * is already waiting) is queued instead of sent — edit, remove, reorder or
   * send it immediately from the queue list above the input. Off by default. */
  queueMode: boolean;
}

export const AUTOSAVE_MIN = 10;
export const AUTOSAVE_MAX = 60;
export const AUTOSAVE_DEFAULT = 30;

/** Discrete interval choices offered by the auto-save dropdowns, in seconds. */
export const AUTOSAVE_CHOICES: readonly number[] = [10, 15, 20, 30, 45, 60];

let defaults: AiDefaults = {
  agent: DEFAULT_AI_BACKEND,
  mode: "default",
  sendMode: "button",
  activityCollapse: "auto",
  aiAutosaveInterval: AUTOSAVE_DEFAULT,
  queueMode: false,
};

export const getAiDefaults = (): AiDefaults => defaults;

const normalizeSendMode = (raw: unknown): AiSendMode =>
  AI_SEND_MODES.includes(raw as AiSendMode) ? (raw as AiSendMode) : "button";

const normalizeActivityCollapse = (raw: unknown): AiActivityCollapse =>
  raw === "expanded" ? "expanded" : "auto";

export const normalizeAutosaveInterval = (raw: unknown): number => {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) {
    return AUTOSAVE_DEFAULT;
  }
  return Math.min(AUTOSAVE_MAX, Math.max(AUTOSAVE_MIN, Math.round(n)));
};

const normalizeQueueMode = (raw: unknown): boolean => raw === true;

export const setAiDefaults = (raw: {
  agent?: unknown;
  mode?: unknown;
  sendMode?: unknown;
  activityCollapse?: unknown;
  aiAutosaveInterval?: unknown;
  queueMode?: unknown;
}): void => {
  defaults = {
    agent: isKnownBackend(raw.agent) ? raw.agent : DEFAULT_AI_BACKEND,
    mode: typeof raw.mode === "string" && raw.mode ? raw.mode : "default",
    sendMode: normalizeSendMode(raw.sendMode),
    activityCollapse: normalizeActivityCollapse(raw.activityCollapse),
    aiAutosaveInterval: normalizeAutosaveInterval(raw.aiAutosaveInterval),
    queueMode: normalizeQueueMode(raw.queueMode),
  };
};
