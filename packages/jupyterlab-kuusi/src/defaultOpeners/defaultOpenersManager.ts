import type { DocumentRegistry } from "@jupyterlab/docregistry";
import type { ISettingRegistry } from "@jupyterlab/settingregistry";
import {
  DEFAULT_OPENERS_PLUGIN_ID,
  DOC_MANAGER_SETTINGS_PLUGIN_ID,
  FACTORY_EDITOR,
  FACTORY_KUUSI_AI_AGENT,
  FACTORY_NOTEBOOK,
  FILE_TYPE_AGENT,
  FILE_TYPE_MARKDOWN,
  FILE_TYPE_NOTEBOOK,
} from "./constants";
import {
  DEFAULT_OPENERS_STATE,
  type DefaultOpenersState,
  setDefaultOpenersState,
} from "./defaultOpenersState";
import { effectiveDefaultOpenersState } from "./openersStateForRelease";
import {
  setMarkdownAutoReloadDefault,
  setNotebookAutoReloadDefault,
} from "../notebookAutoReloadRegistry";
import {
  getEnabledRenderViews,
  getRenderViewOrder,
  setEnabledRenderViews,
  normalizeRenderViewOrder,
  setRenderViewOrder,
} from "../renderViewOrder";
import { setAiChatEnabled } from "../ai/aiEnabled";
import { setSplitViewOnOpen } from "../kuusiSplitOnOpen";
import { setAiDefaults } from "../ai/aiDefaults";

const readBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const normalizeState = (raw: Record<string, unknown>): DefaultOpenersState => ({
  notebook: readBoolean(
    raw.useKuusiForNotebook,
    DEFAULT_OPENERS_STATE.notebook,
  ),
  markdown: readBoolean(
    raw.useKuusiForMarkdown,
    DEFAULT_OPENERS_STATE.markdown,
  ),
  agent: readBoolean(raw.useKuusiForAgent, DEFAULT_OPENERS_STATE.agent),
});

const buildDefaultViewers = (
  current: Record<string, string>,
  state: DefaultOpenersState,
): Record<string, string> => {
  const next = { ...current };

  // Notebook / Markdown always open the left editor factory. When the Kuusi
  // opener toggle is on, bindKuusiSplitWorkspaceOnOpen adds the render pane.
  next[FILE_TYPE_NOTEBOOK] = FACTORY_NOTEBOOK;
  next[FILE_TYPE_MARKDOWN] = FACTORY_EDITOR;

  // .agent chats: Kuusi AI Agent when the toggle is on, plain Editor otherwise.
  next[FILE_TYPE_AGENT] = state.agent
    ? FACTORY_KUUSI_AI_AGENT
    : FACTORY_EDITOR;

  return next;
};

const CELL_BAR_VAR = "--kuusi-cell-bar-command";

/** Colour of the bar beside the selected cell in command mode ("" = Jupyter's). */
const applyCellBarColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(CELL_BAR_VAR, value);
  } else {
    root.style.removeProperty(CELL_BAR_VAR);
  }
};

const CELL_BAR_EDIT_VAR = "--kuusi-cell-bar-edit";

/** Colour of the bar beside the cell being edited ("" follows the command-mode bar). */
const applyCellBarEditColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(CELL_BAR_EDIT_VAR, value);
  } else {
    root.style.removeProperty(CELL_BAR_EDIT_VAR);
  }
};

const CELL_BORDER_VAR = "--kuusi-cell-border";

/** Colour of the ring round the selected cell ("" = Jupyter's own). */
const applyCellBorderColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(CELL_BORDER_VAR, value);
    // The editor's own border while editing uses this Jupyter variable.
    root.style.setProperty("--jp-cell-editor-active-border-color", value);
  } else {
    root.style.removeProperty(CELL_BORDER_VAR);
    root.style.removeProperty("--jp-cell-editor-active-border-color");
  }
};

const AI_INSERT_COLOR_VAR = "--kuusi-ai-insert-color";

/** Colour of the Kuusi AI block [+] insert button ("" keeps the neutral default). */
const applyAiInsertButtonColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(AI_INSERT_COLOR_VAR, value);
  } else {
    root.style.removeProperty(AI_INSERT_COLOR_VAR);
  }
};

const AI_INSERT_STYLES = ["hover", "always", "filled", "plain"] as const;

/** Look of the [+] insert button. "hover" (default) reveals it on hover; the
 * others are driven by a data attribute the ai.css stylesheet reads. */
const applyAiInsertButtonStyle = (style: unknown): void => {
  const value = typeof style === "string" ? style : "";
  const root = document.documentElement;

  if ((AI_INSERT_STYLES as readonly string[]).includes(value) && value !== "hover") {
    root.dataset.kuusiAiInsertStyle = value;
  } else {
    delete root.dataset.kuusiAiInsertStyle;
  }
};

/** Opt-in border around each AI reply block that has a [+] button. */
const applyAiBlockBorder = (show: unknown): void => {
  const root = document.documentElement;

  if (show === true) {
    root.dataset.kuusiAiBlockBorder = "1";
  } else {
    delete root.dataset.kuusiAiBlockBorder;
  }
};

const AI_BLOCK_BORDER_COLOR_VAR = "--kuusi-ai-block-border-color";

/** Colour of the reply block border. "" falls back to the insert button
 * color, then the theme border (see ai.css). */
const applyAiBlockBorderColor = (color: unknown): void =>
  applyAiCssColor(AI_BLOCK_BORDER_COLOR_VAR, color);

const AI_BLOCK_BORDER_WIDTH_VAR = "--kuusi-ai-block-border-width";
const AI_BLOCK_BORDER_WIDTH_DEFAULT = 1;

const clampAiBlockBorderWidth = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return AI_BLOCK_BORDER_WIDTH_DEFAULT;
  }
  return Math.max(1, Math.min(6, Math.round(n)));
};

/** Thickness of the reply block border (px). Always written so CSS can read
 * it whenever the border is on. */
const applyAiBlockBorderWidth = (value: unknown): void => {
  document.documentElement.style.setProperty(
    AI_BLOCK_BORDER_WIDTH_VAR,
    `${clampAiBlockBorderWidth(value)}px`,
  );
};

const AI_BLOCK_BORDER_STYLES = ["solid", "dashed", "dotted", "double"] as const;
const AI_BLOCK_BORDER_STYLE_VAR = "--kuusi-ai-block-border-style";
const AI_BLOCK_BORDER_STYLE_DEFAULT = "solid";

/** Line style of the reply block border. */
const applyAiBlockBorderStyle = (style: unknown): void => {
  const value =
    typeof style === "string" &&
    (AI_BLOCK_BORDER_STYLES as readonly string[]).includes(style)
      ? style
      : AI_BLOCK_BORDER_STYLE_DEFAULT;
  document.documentElement.style.setProperty(AI_BLOCK_BORDER_STYLE_VAR, value);
};

const AI_BLOCK_BG_COLOR_VAR = "--kuusi-ai-block-bg-color";

/** Background color of the reply block, independent of the border. "" keeps
 * it transparent — clears the `data-kuusi-ai-block-bg` flag ai.css reads, so
 * no background layer (and its extra padding) is added at all. */
const applyAiBlockBackgroundColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(AI_BLOCK_BG_COLOR_VAR, value);
    root.dataset.kuusiAiBlockBg = "1";
  } else {
    root.style.removeProperty(AI_BLOCK_BG_COLOR_VAR);
    delete root.dataset.kuusiAiBlockBg;
  }
};

/** Opt-in soft shadow around each AI reply block that has a [+] button. */
const applyAiBlockShadow = (show: unknown): void => {
  const root = document.documentElement;

  if (show === true) {
    root.dataset.kuusiAiBlockShadow = "1";
  } else {
    delete root.dataset.kuusiAiBlockShadow;
  }
};

const AI_BLOCK_RADIUS_VAR = "--kuusi-ai-block-radius";
const AI_BLOCK_RADIUS_DEFAULT = 6;

const clampAiBlockRadius = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return AI_BLOCK_RADIUS_DEFAULT;
  }
  return Math.max(0, Math.min(24, Math.round(value)));
};

/** Corner radius of the reply-block frame (px). Always written so CSS can
 * read it whenever border and/or shadow is on. */
const applyAiBlockRadius = (value: unknown): void => {
  document.documentElement.style.setProperty(
    AI_BLOCK_RADIUS_VAR,
    `${clampAiBlockRadius(value)}px`,
  );
};

const AI_USER_MSG_COLOR_VAR = "--kuusi-ai-user-color";

/** Colour of the sent user message — the `>` marker (terminal) or the bubble
 * background (bubble). "" keeps the default accent. */
const applyAiUserMsgColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(AI_USER_MSG_COLOR_VAR, value);
  } else {
    root.style.removeProperty(AI_USER_MSG_COLOR_VAR);
  }
};

const AI_USER_MSG_STYLES = ["terminal", "bubble", "plain"] as const;

/** Look of the sent user message. "terminal" (default) is the `>`-prefixed echo;
 * the others are driven by a data attribute the ai.css stylesheet reads. */
const applyAiUserMsgStyle = (style: unknown): void => {
  const value = typeof style === "string" ? style : "";
  const root = document.documentElement;

  if ((AI_USER_MSG_STYLES as readonly string[]).includes(value) && value !== "terminal") {
    root.dataset.kuusiAiUserStyle = value;
  } else {
    delete root.dataset.kuusiAiUserStyle;
  }
};

const AI_STRONG_COLOR_VAR = "--kuusi-ai-strong-color";
const AI_EM_COLOR_VAR = "--kuusi-ai-em-color";

/** Apply a hex colour to a CSS variable on `:root`, or clear it when empty. */
const applyAiCssColor = (cssVar: string, color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(cssVar, value);
  } else {
    root.style.removeProperty(cssVar);
  }
};

const applyAiStrongColor = (color: unknown): void =>
  applyAiCssColor(AI_STRONG_COLOR_VAR, color);

const applyAiEmColor = (color: unknown): void =>
  applyAiCssColor(AI_EM_COLOR_VAR, color);

/** Hide chat message timestamps when the setting is off (default is show). */
const applyAiShowTimestamps = (show: unknown): void => {
  const root = document.documentElement;

  if (show === false) {
    root.dataset.kuusiAiHideTimestamps = "1";
  } else {
    delete root.dataset.kuusiAiHideTimestamps;
  }
};

const AI_INPUT_BORDER_COLOR_VAR = "--kuusi-ai-input-border-color";

/** Colour of the chat input bar's border. "" keeps the theme border. */
const applyAiInputBorderColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(AI_INPUT_BORDER_COLOR_VAR, value);
  } else {
    root.style.removeProperty(AI_INPUT_BORDER_COLOR_VAR);
  }
};

const AI_INPUT_BG_COLOR_VAR = "--kuusi-ai-input-bg-color";

/** Colour of the chat input bar's background. "" keeps the theme layout color. */
const applyAiInputBackgroundColor = (color: unknown): void => {
  const value = typeof color === "string" ? color.trim() : "";
  const root = document.documentElement;

  if (/^#[0-9a-f]{3,8}$/i.test(value)) {
    root.style.setProperty(AI_INPUT_BG_COLOR_VAR, value);
  } else {
    root.style.removeProperty(AI_INPUT_BG_COLOR_VAR);
  }
};

const AI_INPUT_BG_OPACITY_VAR = "--kuusi-ai-input-bg-opacity";
const AI_INPUT_BG_OPACITY_DEFAULT = 100;

const clampAiInputBgOpacity = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return AI_INPUT_BG_OPACITY_DEFAULT;
  }
  return Math.max(10, Math.min(100, Math.round(n)));
};

/** Opacity of the chat input bar's background, fed as a percentage into the
 * ai.css color-mix() — the border and the typed text stay fully opaque. */
const applyAiInputBackgroundOpacity = (value: unknown): void => {
  document.documentElement.style.setProperty(
    AI_INPUT_BG_OPACITY_VAR,
    `${clampAiInputBgOpacity(value)}%`,
  );
};

const AI_MENU_BORDER_COLOR_VAR = "--kuusi-ai-menu-border-color";
const AI_MENU_BG_COLOR_VAR = "--kuusi-ai-menu-bg-color";
const AI_MENU_TEXT_COLOR_VAR = "--kuusi-ai-menu-text-color";

/** Colour of the border of the pop-up menus above the chat input (agent
 * switcher, @-mention file list). "" keeps the theme border. */
const applyAiMenuBorderColor = (color: unknown): void =>
  applyAiCssColor(AI_MENU_BORDER_COLOR_VAR, color);

/** Colour of the background of those same pop-up menus. "" keeps the theme
 * layout color. */
const applyAiMenuBackgroundColor = (color: unknown): void =>
  applyAiCssColor(AI_MENU_BG_COLOR_VAR, color);

/** Colour of the item text in those same pop-up menus. "" keeps the theme
 * text color — useful when the default gray reads too faint against a
 * custom menu background. */
const applyAiMenuTextColor = (color: unknown): void =>
  applyAiCssColor(AI_MENU_TEXT_COLOR_VAR, color);

const AI_PANEL_BG_COLOR_VAR = "--kuusi-ai-panel-bg-color";
const AI_PANEL_BG_OPACITY_VAR = "--kuusi-ai-panel-bg-opacity";
const AI_PANEL_BG_OPACITY_DEFAULT = 20;

const clampAiPanelBgOpacity = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return AI_PANEL_BG_OPACITY_DEFAULT;
  }
  return Math.max(10, Math.min(100, Math.round(n)));
};

/** Colour of the background of the Queue card and the session ("Ready")
 * drawer above the chat input — same card idiom, one shared setting. ""
 * keeps the theme layout color. */
const applyAiPanelBackgroundColor = (color: unknown): void =>
  applyAiCssColor(AI_PANEL_BG_COLOR_VAR, color);

/** Opacity of that same background, fed as a percentage into ai.css's
 * color-mix() — same mechanism as the chat input's own background opacity. */
const applyAiPanelBackgroundOpacity = (value: unknown): void => {
  document.documentElement.style.setProperty(
    AI_PANEL_BG_OPACITY_VAR,
    `${clampAiPanelBgOpacity(value)}%`,
  );
};

const OUTLINE_MENU_BG_OPACITY_VAR = "--kuusi-outline-menu-bg-opacity";
const OUTLINE_MENU_BG_OPACITY_DEFAULT = 100;

const clampOutlineMenuBgOpacity = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return OUTLINE_MENU_BG_OPACITY_DEFAULT;
  }
  return Math.max(10, Math.min(100, Math.round(n)));
};

/** Opacity of the Outline dropdown's background (Article/Markdown capsule,
 * Notebook and Editor toolbars share one setting), fed as a percentage into
 * chrome.css's color-mix() — same mechanism as the AI panel's own opacity. */
const applyOutlineMenuBgOpacity = (value: unknown): void => {
  document.documentElement.style.setProperty(
    OUTLINE_MENU_BG_OPACITY_VAR,
    `${clampOutlineMenuBgOpacity(value)}%`,
  );
};

/** Point JupyterLab's document autosave at the Kuusi interval (seconds), so the
 * same slider governs notebook / Markdown saves as the AI chat autosave. */
const applyDocAutosaveInterval = (
  settings: ISettingRegistry.ISettings | null,
  seconds: number,
): void => {
  if (!settings) {
    return;
  }
  try {
    if (settings.get("autosaveInterval").composite === seconds) {
      return;
    }
  } catch {
    // fall through and set it
  }
  void settings.set("autosaveInterval", seconds).catch(() => undefined);
};

export class DefaultOpenersManager {
  private _registry: ISettingRegistry;
  private _docRegistry: DocumentRegistry;
  private _kuusiSettings: ISettingRegistry.ISettings | null = null;
  private _docManagerSettings: ISettingRegistry.ISettings | null = null;
  private _state: DefaultOpenersState = { ...DEFAULT_OPENERS_STATE };
  private _ready: Promise<void>;
  private _whenAppReady: Promise<unknown>;
  private _applying = false;
  private _updating = false;

  constructor(
    registry: ISettingRegistry,
    docRegistry: DocumentRegistry,
    whenAppReady: Promise<unknown> = Promise.resolve(),
  ) {
    this._registry = registry;
    this._docRegistry = docRegistry;
    this._whenAppReady = whenAppReady;
    this._ready = this._initialize();
  }

  get state(): DefaultOpenersState {
    return { ...this._state };
  }

  ready(): Promise<void> {
    return this._ready;
  }

  get cellBarColor(): string {
    const value = this._kuusiSettings?.composite.cellBarColor;
    return typeof value === "string" ? value : "";
  }

  get autoReloadDefault(): boolean {
    const value = this._kuusiSettings?.composite.autoReloadDefault;
    return typeof value === "boolean" ? value : true;
  }

  async setAutoReloadDefault(enabled: boolean): Promise<void> {
    await this._ready;
    setNotebookAutoReloadDefault(enabled);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "autoReloadDefault",
        enabled,
      );
    } finally {
      this._updating = false;
    }
  }

  get markdownAutoReloadDefault(): boolean {
    const value = this._kuusiSettings?.composite.markdownAutoReloadDefault;
    return typeof value === "boolean" ? value : true;
  }

  async setMarkdownAutoReloadDefault(enabled: boolean): Promise<void> {
    await this._ready;
    setMarkdownAutoReloadDefault(enabled);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "markdownAutoReloadDefault",
        enabled,
      );
    } finally {
      this._updating = false;
    }
  }

  get enableAiChat(): boolean {
    const value = this._kuusiSettings?.composite.enableAiChat;
    return typeof value === "boolean" ? value : false;
  }

  async setEnableAiChat(enabled: boolean): Promise<void> {
    await this._ready;
    setAiChatEnabled(enabled);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "enableAiChat",
        enabled,
      );
    } finally {
      this._updating = false;
    }
  }

  get splitViewOnOpen(): boolean {
    const value = this._kuusiSettings?.composite.splitViewOnOpen;
    return typeof value === "boolean" ? value : true;
  }

  async setSplitViewOnOpen(enabled: boolean): Promise<void> {
    await this._ready;
    setSplitViewOnOpen(enabled);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "splitViewOnOpen",
        enabled,
      );
    } finally {
      this._updating = false;
    }
  }

  get aiAgent(): string {
    const value = this._kuusiSettings?.composite.aiAgent;
    return typeof value === "string" ? value : "claude";
  }

  async setAiAgent(agent: string): Promise<void> {
    await this._ready;
    setAiDefaults({ agent, mode: this.aiDefaultMode, sendMode: this.aiSendMode, activityCollapse: this.aiActivityCollapse, aiAutosaveInterval: this.aiAutosaveInterval, queueMode: this.aiQueueMode });
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiAgent", agent);
    } finally {
      this._updating = false;
    }
  }

  get aiDefaultMode(): string {
    const value = this._kuusiSettings?.composite.aiDefaultMode;
    return typeof value === "string" ? value : "default";
  }

  async setAiDefaultMode(mode: string): Promise<void> {
    await this._ready;
    setAiDefaults({ agent: this.aiAgent, mode, sendMode: this.aiSendMode, activityCollapse: this.aiActivityCollapse, aiAutosaveInterval: this.aiAutosaveInterval, queueMode: this.aiQueueMode });
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiDefaultMode", mode);
    } finally {
      this._updating = false;
    }
  }

  get aiSendMode(): string {
    const value = this._kuusiSettings?.composite.aiSendMode;
    return typeof value === "string" ? value : "button";
  }

  async setAiSendMode(mode: string): Promise<void> {
    await this._ready;
    setAiDefaults({ agent: this.aiAgent, mode: this.aiDefaultMode, sendMode: mode, activityCollapse: this.aiActivityCollapse, aiAutosaveInterval: this.aiAutosaveInterval, queueMode: this.aiQueueMode });
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiSendMode", mode);
    } finally {
      this._updating = false;
    }
  }

  get aiActivityCollapse(): string {
    const value = this._kuusiSettings?.composite.aiActivityCollapse;
    return value === "expanded" ? "expanded" : "auto";
  }

  async setAiActivityCollapse(value: string): Promise<void> {
    await this._ready;
    setAiDefaults({
      agent: this.aiAgent,
      mode: this.aiDefaultMode,
      sendMode: this.aiSendMode,
      activityCollapse: value,
      aiAutosaveInterval: this.aiAutosaveInterval,
      queueMode: this.aiQueueMode,
    });
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiActivityCollapse", value);
    } finally {
      this._updating = false;
    }
  }

  get aiQueueMode(): boolean {
    const value = this._kuusiSettings?.composite.aiQueueMode;
    return typeof value === "boolean" ? value : false;
  }

  async setAiQueueMode(value: boolean): Promise<void> {
    await this._ready;
    setAiDefaults({
      agent: this.aiAgent,
      mode: this.aiDefaultMode,
      sendMode: this.aiSendMode,
      activityCollapse: this.aiActivityCollapse,
      aiAutosaveInterval: this.aiAutosaveInterval,
      queueMode: value,
    });
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiQueueMode", value);
    } finally {
      this._updating = false;
    }
  }

  /** Notebook + Markdown autosave interval. Backed by JupyterLab's single global
   * docmanager timer, so notebook and Markdown necessarily share this value. */
  get autosaveInterval(): number {
    const value = this._kuusiSettings?.composite.autosaveInterval;
    const n = typeof value === "number" ? value : 30;
    return Math.min(60, Math.max(10, Math.round(n)));
  }

  async setAutosaveInterval(seconds: number): Promise<void> {
    await this._ready;
    const v = Math.min(60, Math.max(10, Math.round(seconds)));
    applyDocAutosaveInterval(this._docManagerSettings, v);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "autosaveInterval", v);
    } finally {
      this._updating = false;
    }
  }

  /** The AI chat's own autosave interval (packs the chat to its `.agent`),
   * independent of the notebook/Markdown docmanager interval above. */
  get aiAutosaveInterval(): number {
    const value = this._kuusiSettings?.composite.aiAutosaveInterval;
    const n = typeof value === "number" ? value : 30;
    return Math.min(60, Math.max(10, Math.round(n)));
  }

  async setAiAutosaveInterval(seconds: number): Promise<void> {
    await this._ready;
    const v = Math.min(60, Math.max(10, Math.round(seconds)));
    setAiDefaults({
      agent: this.aiAgent,
      mode: this.aiDefaultMode,
      sendMode: this.aiSendMode,
      activityCollapse: this.aiActivityCollapse,
      aiAutosaveInterval: v,
      queueMode: this.aiQueueMode,
    });
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiAutosaveInterval", v);
    } finally {
      this._updating = false;
    }
  }

  get aiInsertButtonColor(): string {
    const value = this._kuusiSettings?.composite.aiInsertButtonColor;
    return typeof value === "string" ? value : "";
  }

  async setAiInsertButtonColor(color: string): Promise<void> {
    await this._ready;
    applyAiInsertButtonColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiInsertButtonColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiInsertButtonStyle(): string {
    const value = this._kuusiSettings?.composite.aiInsertButtonStyle;
    return typeof value === "string" ? value : "hover";
  }

  async setAiInsertButtonStyle(style: string): Promise<void> {
    await this._ready;
    applyAiInsertButtonStyle(style);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiInsertButtonStyle", style);
    } finally {
      this._updating = false;
    }
  }

  get aiBlockBorder(): boolean {
    return this._kuusiSettings?.composite.aiBlockBorder === true;
  }

  async setAiBlockBorder(show: boolean): Promise<void> {
    await this._ready;
    applyAiBlockBorder(show);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiBlockBorder", show);
    } finally {
      this._updating = false;
    }
  }

  get aiBlockBorderColor(): string {
    const value = this._kuusiSettings?.composite.aiBlockBorderColor;
    return typeof value === "string" ? value : "";
  }

  async setAiBlockBorderColor(color: string): Promise<void> {
    await this._ready;
    applyAiBlockBorderColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiBlockBorderColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiBlockBorderWidth(): number {
    return clampAiBlockBorderWidth(this._kuusiSettings?.composite.aiBlockBorderWidth);
  }

  async setAiBlockBorderWidth(width: number): Promise<void> {
    await this._ready;
    const value = clampAiBlockBorderWidth(width);
    applyAiBlockBorderWidth(value);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiBlockBorderWidth", value);
    } finally {
      this._updating = false;
    }
  }

  get aiBlockBorderStyle(): string {
    const value = this._kuusiSettings?.composite.aiBlockBorderStyle;
    return typeof value === "string" ? value : AI_BLOCK_BORDER_STYLE_DEFAULT;
  }

  async setAiBlockBorderStyle(style: string): Promise<void> {
    await this._ready;
    applyAiBlockBorderStyle(style);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiBlockBorderStyle", style);
    } finally {
      this._updating = false;
    }
  }

  get aiBlockBackgroundColor(): string {
    const value = this._kuusiSettings?.composite.aiBlockBackgroundColor;
    return typeof value === "string" ? value : "";
  }

  async setAiBlockBackgroundColor(color: string): Promise<void> {
    await this._ready;
    applyAiBlockBackgroundColor(color);
    this._updating = true;
    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "aiBlockBackgroundColor",
        color,
      );
    } finally {
      this._updating = false;
    }
  }

  get aiBlockShadow(): boolean {
    return this._kuusiSettings?.composite.aiBlockShadow === true;
  }

  async setAiBlockShadow(show: boolean): Promise<void> {
    await this._ready;
    applyAiBlockShadow(show);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiBlockShadow", show);
    } finally {
      this._updating = false;
    }
  }

  get aiBlockRadius(): number {
    return clampAiBlockRadius(this._kuusiSettings?.composite.aiBlockRadius);
  }

  async setAiBlockRadius(radius: number): Promise<void> {
    await this._ready;
    const value = clampAiBlockRadius(radius);
    applyAiBlockRadius(value);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiBlockRadius", value);
    } finally {
      this._updating = false;
    }
  }

  get aiUserMsgColor(): string {
    const value = this._kuusiSettings?.composite.aiUserMsgColor;
    return typeof value === "string" ? value : "";
  }

  async setAiUserMsgColor(color: string): Promise<void> {
    await this._ready;
    applyAiUserMsgColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiUserMsgColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiUserMsgStyle(): string {
    const value = this._kuusiSettings?.composite.aiUserMsgStyle;
    return typeof value === "string" ? value : "terminal";
  }

  async setAiUserMsgStyle(style: string): Promise<void> {
    await this._ready;
    applyAiUserMsgStyle(style);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiUserMsgStyle", style);
    } finally {
      this._updating = false;
    }
  }

  get aiStrongColor(): string {
    const value = this._kuusiSettings?.composite.aiStrongColor;
    return typeof value === "string" ? value : "";
  }

  async setAiStrongColor(color: string): Promise<void> {
    await this._ready;
    applyAiStrongColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiStrongColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiEmColor(): string {
    const value = this._kuusiSettings?.composite.aiEmColor;
    return typeof value === "string" ? value : "";
  }

  async setAiEmColor(color: string): Promise<void> {
    await this._ready;
    applyAiEmColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiEmColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiShowTimestamps(): boolean {
    return this._kuusiSettings?.composite.aiShowTimestamps !== false;
  }

  async setAiShowTimestamps(show: boolean): Promise<void> {
    await this._ready;
    applyAiShowTimestamps(show);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiShowTimestamps", show);
    } finally {
      this._updating = false;
    }
  }

  get aiInputBorderColor(): string {
    const value = this._kuusiSettings?.composite.aiInputBorderColor;
    return typeof value === "string" ? value : "";
  }

  async setAiInputBorderColor(color: string): Promise<void> {
    await this._ready;
    applyAiInputBorderColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiInputBorderColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiInputBackgroundColor(): string {
    const value = this._kuusiSettings?.composite.aiInputBackgroundColor;
    return typeof value === "string" ? value : "";
  }

  async setAiInputBackgroundColor(color: string): Promise<void> {
    await this._ready;
    applyAiInputBackgroundColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiInputBackgroundColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiInputBackgroundOpacity(): number {
    return clampAiInputBgOpacity(
      this._kuusiSettings?.composite.aiInputBackgroundOpacity,
    );
  }

  async setAiInputBackgroundOpacity(opacity: number): Promise<void> {
    await this._ready;
    const value = clampAiInputBgOpacity(opacity);
    applyAiInputBackgroundOpacity(value);
    this._updating = true;
    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "aiInputBackgroundOpacity",
        value,
      );
    } finally {
      this._updating = false;
    }
  }

  get aiMenuBorderColor(): string {
    const value = this._kuusiSettings?.composite.aiMenuBorderColor;
    return typeof value === "string" ? value : "";
  }

  async setAiMenuBorderColor(color: string): Promise<void> {
    await this._ready;
    applyAiMenuBorderColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiMenuBorderColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiMenuBackgroundColor(): string {
    const value = this._kuusiSettings?.composite.aiMenuBackgroundColor;
    return typeof value === "string" ? value : "";
  }

  async setAiMenuBackgroundColor(color: string): Promise<void> {
    await this._ready;
    applyAiMenuBackgroundColor(color);
    this._updating = true;
    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "aiMenuBackgroundColor",
        color,
      );
    } finally {
      this._updating = false;
    }
  }

  get aiMenuTextColor(): string {
    const value = this._kuusiSettings?.composite.aiMenuTextColor;
    return typeof value === "string" ? value : "";
  }

  async setAiMenuTextColor(color: string): Promise<void> {
    await this._ready;
    applyAiMenuTextColor(color);
    this._updating = true;
    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "aiMenuTextColor", color);
    } finally {
      this._updating = false;
    }
  }

  get aiPanelBackgroundColor(): string {
    const value = this._kuusiSettings?.composite.aiPanelBackgroundColor;
    return typeof value === "string" ? value : "";
  }

  async setAiPanelBackgroundColor(color: string): Promise<void> {
    await this._ready;
    applyAiPanelBackgroundColor(color);
    this._updating = true;
    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "aiPanelBackgroundColor",
        color,
      );
    } finally {
      this._updating = false;
    }
  }

  get aiPanelBackgroundOpacity(): number {
    return clampAiPanelBgOpacity(
      this._kuusiSettings?.composite.aiPanelBackgroundOpacity,
    );
  }

  async setAiPanelBackgroundOpacity(opacity: number): Promise<void> {
    await this._ready;
    const value = clampAiPanelBgOpacity(opacity);
    applyAiPanelBackgroundOpacity(value);
    this._updating = true;
    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "aiPanelBackgroundOpacity",
        value,
      );
    } finally {
      this._updating = false;
    }
  }

  get outlineMenuOpacity(): number {
    return clampOutlineMenuBgOpacity(
      this._kuusiSettings?.composite.outlineMenuOpacity,
    );
  }

  async setOutlineMenuOpacity(opacity: number): Promise<void> {
    await this._ready;
    const value = clampOutlineMenuBgOpacity(opacity);
    applyOutlineMenuBgOpacity(value);
    this._updating = true;
    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "outlineMenuOpacity",
        value,
      );
    } finally {
      this._updating = false;
    }
  }

  get cellBarEditColor(): string {
    const value = this._kuusiSettings?.composite.cellBarEditColor;
    return typeof value === "string" ? value : "";
  }

  async setCellBarEditColor(color: string): Promise<void> {
    await this._ready;
    applyCellBarEditColor(color);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "cellBarEditColor",
        color,
      );
    } finally {
      this._updating = false;
    }
  }

  get cellBorderColor(): string {
    const value = this._kuusiSettings?.composite.cellBorderColor;
    return typeof value === "string" ? value : "";
  }

  async setCellBorderColor(color: string): Promise<void> {
    await this._ready;
    applyCellBorderColor(color);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "cellBorderColor",
        color,
      );
    } finally {
      this._updating = false;
    }
  }

  async setCellBarColor(color: string): Promise<void> {
    await this._ready;
    applyCellBarColor(color);
    this._updating = true;

    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "cellBarColor", color);
    } finally {
      this._updating = false;
    }
  }

  async setViewOrder(order: string[]): Promise<void> {
    await this._ready;

    const next = normalizeRenderViewOrder(order);
    setRenderViewOrder(next);

    this._updating = true;

    try {
      await this._registry.set(DEFAULT_OPENERS_PLUGIN_ID, "viewOrder", next);
    } finally {
      this._updating = false;
    }
  }

  async setEnabledViews(ids: string[]): Promise<void> {
    await this._ready;

    setEnabledRenderViews(ids);
    this._updating = true;

    try {
      await this._registry.set(
        DEFAULT_OPENERS_PLUGIN_ID,
        "enabledViews",
        getEnabledRenderViews(),
      );
    } finally {
      this._updating = false;
    }
  }

  get enabledViews(): string[] {
    return getEnabledRenderViews();
  }

  get viewOrder(): string[] {
    return getRenderViewOrder();
  }

  async setState(next: DefaultOpenersState): Promise<void> {
    await this._ready;

    this._state = effectiveDefaultOpenersState(next);
    setDefaultOpenersState(this._state);

    this._updating = true;

    try {
      await Promise.all([
        this._registry.set(
          DEFAULT_OPENERS_PLUGIN_ID,
          "useKuusiForNotebook",
          this._state.notebook,
        ),
        this._registry.set(
          DEFAULT_OPENERS_PLUGIN_ID,
          "useKuusiForMarkdown",
          this._state.markdown,
        ),
        this._registry.set(
          DEFAULT_OPENERS_PLUGIN_ID,
          "useKuusiForAgent",
          this._state.agent,
        ),
      ]);
    } finally {
      this._updating = false;
    }

    await this._applyDefaultViewers();
  }

  private async _initialize(): Promise<void> {
    this._kuusiSettings = await this._registry.load(DEFAULT_OPENERS_PLUGIN_ID);
    this._state = effectiveDefaultOpenersState(
      normalizeState(this._kuusiSettings.composite as Record<string, unknown>),
    );
    setDefaultOpenersState(this._state);
    setRenderViewOrder(this._kuusiSettings.composite.viewOrder);
    setEnabledRenderViews(this._kuusiSettings.composite.enabledViews);
    setSplitViewOnOpen(this._kuusiSettings.composite.splitViewOnOpen);
    setAiChatEnabled(this._kuusiSettings.composite.enableAiChat);
    setAiDefaults({
      agent: this._kuusiSettings.composite.aiAgent,
      mode: this._kuusiSettings.composite.aiDefaultMode,
      sendMode: this._kuusiSettings.composite.aiSendMode,
      activityCollapse: this._kuusiSettings.composite.aiActivityCollapse,
      aiAutosaveInterval: this._kuusiSettings.composite.aiAutosaveInterval,
      queueMode: this._kuusiSettings.composite.aiQueueMode,
    });
    applyCellBarColor(this._kuusiSettings.composite.cellBarColor);
    applyCellBorderColor(this._kuusiSettings.composite.cellBorderColor);
    applyCellBarEditColor(this._kuusiSettings.composite.cellBarEditColor);
    applyAiInsertButtonColor(this._kuusiSettings.composite.aiInsertButtonColor);
    applyAiInsertButtonStyle(this._kuusiSettings.composite.aiInsertButtonStyle);
    applyAiBlockBorder(this._kuusiSettings.composite.aiBlockBorder);
    applyAiBlockBorderColor(this._kuusiSettings.composite.aiBlockBorderColor);
    applyAiBlockBorderWidth(this._kuusiSettings.composite.aiBlockBorderWidth);
    applyAiBlockBorderStyle(this._kuusiSettings.composite.aiBlockBorderStyle);
    applyAiBlockBackgroundColor(
      this._kuusiSettings.composite.aiBlockBackgroundColor,
    );
    applyAiBlockShadow(this._kuusiSettings.composite.aiBlockShadow);
    applyAiBlockRadius(this._kuusiSettings.composite.aiBlockRadius);
    applyAiUserMsgColor(this._kuusiSettings.composite.aiUserMsgColor);
    applyAiUserMsgStyle(this._kuusiSettings.composite.aiUserMsgStyle);
    applyAiStrongColor(this._kuusiSettings.composite.aiStrongColor);
    applyAiEmColor(this._kuusiSettings.composite.aiEmColor);
    applyAiShowTimestamps(this._kuusiSettings.composite.aiShowTimestamps);
    applyAiInputBorderColor(this._kuusiSettings.composite.aiInputBorderColor);
    applyAiInputBackgroundColor(this._kuusiSettings.composite.aiInputBackgroundColor);
    applyAiInputBackgroundOpacity(
      this._kuusiSettings.composite.aiInputBackgroundOpacity,
    );
    applyAiMenuBorderColor(this._kuusiSettings.composite.aiMenuBorderColor);
    applyAiMenuBackgroundColor(this._kuusiSettings.composite.aiMenuBackgroundColor);
    applyAiMenuTextColor(this._kuusiSettings.composite.aiMenuTextColor);
    applyAiPanelBackgroundColor(this._kuusiSettings.composite.aiPanelBackgroundColor);
    applyAiPanelBackgroundOpacity(
      this._kuusiSettings.composite.aiPanelBackgroundOpacity,
    );
    applyOutlineMenuBgOpacity(this._kuusiSettings.composite.outlineMenuOpacity);
    setNotebookAutoReloadDefault(this.autoReloadDefault);
    setMarkdownAutoReloadDefault(this.markdownAutoReloadDefault);

    // The docmanager plugin registers its settings transformer during app
    // startup; loading earlier rejects ("has no transformers yet").
    await this._whenAppReady;
    try {
      this._docManagerSettings = await this._registry.load(
        DOC_MANAGER_SETTINGS_PLUGIN_ID,
      );
    } catch (error) {
      console.warn("jupyterlab-kuusi: docmanager settings unavailable", error);
    }
    applyDocAutosaveInterval(this._docManagerSettings, this.autosaveInterval);

    this._kuusiSettings.changed.connect(() => {
      if (this._applying || this._updating) {
        return;
      }

      setRenderViewOrder(this._kuusiSettings!.composite.viewOrder);
      setEnabledRenderViews(this._kuusiSettings!.composite.enabledViews);
      setSplitViewOnOpen(this._kuusiSettings!.composite.splitViewOnOpen);
      setAiChatEnabled(this._kuusiSettings!.composite.enableAiChat);
      setAiDefaults({
        agent: this._kuusiSettings!.composite.aiAgent,
        mode: this._kuusiSettings!.composite.aiDefaultMode,
        sendMode: this._kuusiSettings!.composite.aiSendMode,
        activityCollapse: this._kuusiSettings!.composite.aiActivityCollapse,
        aiAutosaveInterval: this._kuusiSettings!.composite.aiAutosaveInterval,
        queueMode: this._kuusiSettings!.composite.aiQueueMode,
      });
      applyCellBarColor(this._kuusiSettings!.composite.cellBarColor);
      applyCellBorderColor(this._kuusiSettings!.composite.cellBorderColor);
      applyCellBarEditColor(this._kuusiSettings!.composite.cellBarEditColor);
      applyAiInsertButtonColor(this._kuusiSettings!.composite.aiInsertButtonColor);
      applyAiInsertButtonStyle(this._kuusiSettings!.composite.aiInsertButtonStyle);
      applyAiBlockBorder(this._kuusiSettings!.composite.aiBlockBorder);
      applyAiBlockBorderColor(this._kuusiSettings!.composite.aiBlockBorderColor);
      applyAiBlockBorderWidth(this._kuusiSettings!.composite.aiBlockBorderWidth);
      applyAiBlockBorderStyle(this._kuusiSettings!.composite.aiBlockBorderStyle);
      applyAiBlockBackgroundColor(
        this._kuusiSettings!.composite.aiBlockBackgroundColor,
      );
      applyAiBlockShadow(this._kuusiSettings!.composite.aiBlockShadow);
      applyAiBlockRadius(this._kuusiSettings!.composite.aiBlockRadius);
      applyAiUserMsgColor(this._kuusiSettings!.composite.aiUserMsgColor);
      applyAiUserMsgStyle(this._kuusiSettings!.composite.aiUserMsgStyle);
      applyAiStrongColor(this._kuusiSettings!.composite.aiStrongColor);
      applyAiEmColor(this._kuusiSettings!.composite.aiEmColor);
      applyAiShowTimestamps(this._kuusiSettings!.composite.aiShowTimestamps);
      applyAiInputBorderColor(this._kuusiSettings!.composite.aiInputBorderColor);
      applyAiInputBackgroundColor(
        this._kuusiSettings!.composite.aiInputBackgroundColor,
      );
      applyAiInputBackgroundOpacity(
        this._kuusiSettings!.composite.aiInputBackgroundOpacity,
      );
      applyAiMenuBorderColor(this._kuusiSettings!.composite.aiMenuBorderColor);
      applyAiMenuBackgroundColor(
        this._kuusiSettings!.composite.aiMenuBackgroundColor,
      );
      applyAiMenuTextColor(this._kuusiSettings!.composite.aiMenuTextColor);
      applyAiPanelBackgroundColor(
        this._kuusiSettings!.composite.aiPanelBackgroundColor,
      );
      applyAiPanelBackgroundOpacity(
        this._kuusiSettings!.composite.aiPanelBackgroundOpacity,
      );
      applyOutlineMenuBgOpacity(this._kuusiSettings!.composite.outlineMenuOpacity);
      applyDocAutosaveInterval(this._docManagerSettings, this.autosaveInterval);
      setNotebookAutoReloadDefault(this.autoReloadDefault);
      setMarkdownAutoReloadDefault(this.markdownAutoReloadDefault);

      this._state = effectiveDefaultOpenersState(
        normalizeState(this._kuusiSettings!.composite as Record<string, unknown>),
      );
      setDefaultOpenersState(this._state);
      void this._applyDefaultViewers();
    });

    this._docRegistry.changed.connect(() => {
      void this._applyDefaultViewers();
    });

    await this._applyDefaultViewers();
  }

  private async _applyDefaultViewers(): Promise<void> {
    if (!this._docManagerSettings) {
      return;
    }

    this._applying = true;

    try {
      const current =
        (this._docManagerSettings.get("defaultViewers")
          .composite as Record<string, string> | null) ?? {};
      const applied = effectiveDefaultOpenersState(this._state);
      const next = buildDefaultViewers(current, applied);

      await this._registry.set(
        DOC_MANAGER_SETTINGS_PLUGIN_ID,
        "defaultViewers",
        next,
      );
    } finally {
      this._applying = false;
    }
  }
}

let managerInstance: DefaultOpenersManager | null = null;

export const setDefaultOpenersManager = (
  manager: DefaultOpenersManager,
): void => {
  managerInstance = manager;
};

export const getDefaultOpenersManager = (): DefaultOpenersManager | null =>
  managerInstance;
