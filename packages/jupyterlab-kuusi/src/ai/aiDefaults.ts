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
  /** Seconds between automatic saves of the chat to its `.agent` (10–60). */
  autosaveInterval: number;
}

export const AUTOSAVE_MIN = 10;
export const AUTOSAVE_MAX = 60;
export const AUTOSAVE_DEFAULT = 30;

let defaults: AiDefaults = {
  agent: DEFAULT_AI_BACKEND,
  mode: "default",
  sendMode: "button",
  activityCollapse: "auto",
  autosaveInterval: AUTOSAVE_DEFAULT,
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

export const setAiDefaults = (raw: {
  agent?: unknown;
  mode?: unknown;
  sendMode?: unknown;
  activityCollapse?: unknown;
  autosaveInterval?: unknown;
}): void => {
  defaults = {
    agent: isKnownBackend(raw.agent) ? raw.agent : DEFAULT_AI_BACKEND,
    mode: typeof raw.mode === "string" && raw.mode ? raw.mode : "default",
    sendMode: normalizeSendMode(raw.sendMode),
    activityCollapse: normalizeActivityCollapse(raw.activityCollapse),
    autosaveInterval: normalizeAutosaveInterval(raw.autosaveInterval),
  };
};
