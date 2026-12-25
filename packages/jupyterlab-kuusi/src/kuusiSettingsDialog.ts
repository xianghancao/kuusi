import { Dialog, showDialog } from "@jupyterlab/apputils";
import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { LabIcon } from "@jupyterlab/ui-components";
import { Widget } from "@lumino/widgets";
import type { DefaultOpenersManager } from "./defaultOpeners/defaultOpenersManager";
import { aiChatIcon } from "./ai/aiIcon";
import {
  kuusiLauncherMarkdownIcon,
  kuusiLauncherNotebookIcon,
} from "./launcherIcons";
import { createDefaultOpenersPanel, createSection } from "./defaultOpeners/openersPanel";
import { renderPanelWidgets } from "./panelWidgets";
import { AI_BACKENDS } from "./ai/aiBackends";
import { AUTOSAVE_CHOICES } from "./ai/aiDefaults";
import { APPEARANCE_COLOR_SWATCHES, appendColorPickerSection } from "./colorPicker";
import {
  getActiveLineSettings,
  setActiveLineSettings,
  type ActiveLineStyle,
} from "./activeLineSettings";
import { hostActions } from "./hostActions";
import { getKuusiBundle, type KuusiTranslator } from "./kuusiI18n";
import {
  createKuusiAboutPanel,
  createKuusiCommunityPanel,
  createKuusiFeedbackPanel,
  createKuusiRepositoryPanel,
  createKuusiUpgradePanel,
  createKuusiVersionPanel,
  KUUSI_PIP_UPGRADE,
} from "./kuusiInfoPanels";
import {
  compareVersions,
  getKuusiVersionState,
  refreshKuusiLatestVersion,
  subscribeKuusiVersionState,
} from "./kuusiVersionCheck";
import { KUUSI_VERSION } from "./version";
import { applyKuusiVersionDisplay } from "./kuusiVersionUi";

type SettingsSection =
  | "openers"
  | "notebook"
  | "markdown"
  | "ai"
  | "version"
  | "community"
  | "about";

let lastSettingsSection: SettingsSection = "openers";

const SETTINGS_SECTIONS: Array<{
  id: SettingsSection;
  label: (t: KuusiTranslator) => string;
  icon?: LabIcon;
  versionTab?: boolean;
}> = [
  { id: "openers", label: (t) => t.defaultFiles() },
  { id: "notebook", label: (t) => t.notebookSettings(), icon: kuusiLauncherNotebookIcon },
  { id: "markdown", label: (t) => t.markdownSettings(), icon: kuusiLauncherMarkdownIcon },
  { id: "ai", label: (t) => t.kuusiAi(), icon: aiChatIcon },
  { id: "version", label: (t) => t.version(), versionTab: true },
  { id: "community", label: (t) => t.community() },
  { id: "about", label: (t) => t.about() },
];

/** The pages that make sense where Kuusi shows Markdown files only. */
const MARKDOWN_ONLY_SECTIONS: readonly SettingsSection[] = [
  "openers",
  "community",
  "about",
];

const settingsSections = (): typeof SETTINGS_SECTIONS =>
  hostActions().markdownOnly
    ? SETTINGS_SECTIONS.filter(
        ({ id }) =>
          MARKDOWN_ONLY_SECTIONS.includes(id) || (id === "ai" && hostActions().ai),
      ).map(
        (section) =>
          section.id === "openers"
            ? { ...section, label: () => getKuusiBundle().__("Views and order") }
            : section,
      )
    : SETTINGS_SECTIONS;

/** A small sub-heading used where two old sections are now merged into one tab. */
const createSectionHeading = (text: string): HTMLElement => {
  const heading = document.createElement("h3");
  heading.className = "jp-KuusiSettings-sectionTitle";
  heading.textContent = text;
  return heading;
};

/** A titled section whose body (everything under the heading) can be rebuilt
 * in place — for live previews (colour swatches, button styles) that need to
 * re-render after every change without wiping the heading each time. */
const createRenderableSection = (
  title: string,
): { section: HTMLElement; body: HTMLElement } => {
  const section = createSection(title);
  const body = document.createElement("div");
  section.appendChild(body);
  return { section, body };
};

const createSettingsShell = (
  manager: DefaultOpenersManager,
  t: KuusiTranslator,
  app: JupyterFrontEnd,
): { widget: Widget; dispose: () => void } => {
  const card = document.createElement("div");
  card.className = "jp-KuusiSettings-card";

  const body = document.createElement("div");
  body.className = "jp-KuusiSecondaryMenu jp-KuusiSettings-secondary";

  const nav = document.createElement("div");
  nav.className = "jp-KuusiSecondaryMenu-nav";
  nav.setAttribute("role", "tablist");
  nav.setAttribute("aria-label", t.kuusiSettings());

  const panel = document.createElement("div");
  panel.className =
    "jp-KuusiSecondaryMenu-panel jp-KuusiProductDropdown-panel jp-KuusiSettings-panel";
  panel.setAttribute("role", "tabpanel");

  const openersPanel = createDefaultOpenersPanel(manager);

  // Kuusi AI gets its own tab (it used to ride along at the bottom of
  // Default files). Each logical group of settings is its own titled, bordered
  // section so related controls are easy to tell apart (AGENTS.md: "hard to
  // identify/distinguish settings" was a real complaint about the old flat list).
  const aiPanel = document.createElement("div");

  // Agent & session: turn the feature on, pick which agent, its default
  // permission mode, and which key sends a prompt.
  const aiAgentSection = createSection(t.aiSectionAgent());
  renderPanelWidgets(aiAgentSection, [
    // Where the host brings the agents there is nothing to turn on.
    ...(hostActions().ai
      ? []
      : [
          {
            kind: "toggle" as const,
            label: t.enableAiChat(),
            title: t.enableAiChatTitle(),
            value: manager.enableAiChat,
            onChange: (enabled: boolean) => {
              void manager.setEnableAiChat(enabled);
            },
          },
        ]),
    {
      kind: "select",
      label: t.aiAgent(),
      value: manager.aiAgent,
      groups: [
        {
          label: "",
          options: AI_BACKENDS.map((b) => ({ value: b.id, label: b.label })),
        },
      ],
      onChange: (value: string) => {
        void manager.setAiAgent(value);
      },
    },
    {
      kind: "select",
      label: t.aiDefaultMode(),
      value: manager.aiDefaultMode,
      groups: [
        {
          label: "",
          options: [
            { value: "default", label: "Manual (ask before edits)" },
            { value: "plan", label: "Plan (read-only)" },
            { value: "acceptEdits", label: "Accept edits (auto-write)" },
            { value: "auto", label: "Auto" },
            { value: "bypassPermissions", label: "Bypass permissions" },
          ],
        },
      ],
      onChange: (value: string) => {
        void manager.setAiDefaultMode(value);
      },
    },
    {
      kind: "select",
      label: t.aiSendMode(),
      value: manager.aiSendMode,
      groups: [
        {
          label: "",
          options: [
            { value: "button", label: t.aiSendModeButton() },
            { value: "enter", label: t.aiSendModeEnter() },
            { value: "modEnter", label: t.aiSendModeModEnter() },
          ],
        },
      ],
      onChange: (value: string) => {
        void manager.setAiSendMode(value);
      },
    },
    {
      kind: "toggle",
      label: t.aiQueueMode(),
      title: t.aiQueueModeTitle(),
      value: manager.aiQueueMode,
      onChange: (enabled: boolean) => {
        void manager.setAiQueueMode(enabled);
      },
    },
  ]);
  const aiSendHint = document.createElement("p");
  aiSendHint.className = "jp-KuusiDefaultOpeners-intro";
  aiSendHint.textContent = t.aiSendModeTitle();
  aiAgentSection.appendChild(aiSendHint);
  aiPanel.appendChild(aiAgentSection);

  // Activity & history: how a finished turn's activity collapses, timestamps,
  // and how often the chat is auto-saved to its .agent file.
  const aiActivitySection = createSection(t.aiSectionActivity());
  renderPanelWidgets(aiActivitySection, [
    {
      kind: "select",
      label: t.aiActivityCollapse(),
      value: manager.aiActivityCollapse,
      groups: [
        {
          label: "",
          options: [
            { value: "auto", label: t.aiActivityCollapseAuto() },
            { value: "expanded", label: t.aiActivityCollapseExpanded() },
          ],
        },
      ],
      onChange: (value: string) => {
        void manager.setAiActivityCollapse(value);
      },
    },
  ]);
  const aiActivityHint = document.createElement("p");
  aiActivityHint.className = "jp-KuusiDefaultOpeners-intro";
  aiActivityHint.textContent = t.aiActivityCollapseTitle();
  aiActivitySection.appendChild(aiActivityHint);
  renderPanelWidgets(aiActivitySection, [
    {
      kind: "toggle",
      label: t.aiShowTimestamps(),
      title: t.aiShowTimestampsTitle(),
      value: manager.aiShowTimestamps,
      onChange: (show: boolean) => {
        void manager.setAiShowTimestamps(show);
      },
    },
    {
      kind: "select",
      label: t.autosaveAgent(),
      value: String(manager.aiAutosaveInterval),
      groups: [
        {
          label: "",
          options: AUTOSAVE_CHOICES.map((n) => ({ value: String(n), label: `${n}s` })),
        },
      ],
      onChange: (value: string) => {
        void manager.setAiAutosaveInterval(Number(value));
      },
    },
  ]);
  const aiAutosaveHint = document.createElement("p");
  aiAutosaveHint.className = "jp-KuusiDefaultOpeners-intro";
  aiAutosaveHint.textContent = t.autosaveAgentHint();
  aiActivitySection.appendChild(aiAutosaveHint);
  aiPanel.appendChild(aiActivitySection);

  // Insert ([+]) button appearance. Re-renders so the active colour swatch and
  // the live preview of the button update after each change.
  const aiInsert = createRenderableSection(t.aiSectionInsertButton());
  const renderAiInsert = (): void => {
    aiInsert.body.replaceChildren();
    renderPanelWidgets(aiInsert.body, [
      {
        kind: "select",
        label: t.aiInsertButtonStyle(),
        value: manager.aiInsertButtonStyle,
        groups: [
          {
            label: "",
            options: [
              { value: "hover", label: "Show on hover (default)" },
              { value: "always", label: "Always visible" },
              { value: "filled", label: "Filled" },
              { value: "plain", label: "Plain glyph" },
            ],
          },
        ],
        onChange: (value: string) => {
          void manager.setAiInsertButtonStyle(value).then(renderAiInsert);
        },
      },
    ]);
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiInsertButtonHint();
    aiInsert.body.appendChild(intro);
    appendColorPickerSection(
      aiInsert.body,
      t.aiInsertButtonColor(),
      manager.aiInsertButtonColor,
      (color) => {
        void manager.setAiInsertButtonColor(color).then(renderAiInsert);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
  };
  renderAiInsert();
  aiPanel.appendChild(aiInsert.section);

  // Optional frame around each [+]-bearing reply block: border (color/width/
  // style), background color, shadow, corner radius — all off/empty by default.
  const aiBlockFrame = createRenderableSection(t.aiSectionReplyFrame());
  const renderAiBlockFrame = (): void => {
    aiBlockFrame.body.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiBlockFrameHint();
    aiBlockFrame.body.appendChild(intro);
    renderPanelWidgets(aiBlockFrame.body, [
      {
        kind: "toggle",
        label: t.aiBlockBorder(),
        value: manager.aiBlockBorder,
        onChange: (enabled: boolean) => {
          void manager.setAiBlockBorder(enabled).then(renderAiBlockFrame);
        },
      },
    ]);
    appendColorPickerSection(
      aiBlockFrame.body,
      t.aiBlockBorderColor(),
      manager.aiBlockBorderColor,
      (color) => {
        void manager.setAiBlockBorderColor(color).then(renderAiBlockFrame);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    renderPanelWidgets(aiBlockFrame.body, [
      {
        kind: "slider",
        label: t.aiBlockBorderWidth(),
        value: manager.aiBlockBorderWidth,
        min: 1,
        max: 6,
        step: 1,
        valueSuffix: "px",
        editable: true,
        inputStep: 1,
        onChange: (value: number) => {
          void manager.setAiBlockBorderWidth(value);
        },
      },
      {
        kind: "select",
        label: t.aiBlockBorderStyle(),
        value: manager.aiBlockBorderStyle,
        groups: [
          {
            label: "",
            options: [
              { value: "solid", label: "Solid (default)" },
              { value: "dashed", label: "Dashed" },
              { value: "dotted", label: "Dotted" },
              { value: "double", label: "Double" },
            ],
          },
        ],
        onChange: (value: string) => {
          void manager.setAiBlockBorderStyle(value).then(renderAiBlockFrame);
        },
      },
    ]);
    appendColorPickerSection(
      aiBlockFrame.body,
      t.aiBlockBackgroundColor(),
      manager.aiBlockBackgroundColor,
      (color) => {
        void manager.setAiBlockBackgroundColor(color).then(renderAiBlockFrame);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    renderPanelWidgets(aiBlockFrame.body, [
      {
        kind: "toggle",
        label: t.aiBlockShadow(),
        value: manager.aiBlockShadow,
        onChange: (enabled: boolean) => {
          void manager.setAiBlockShadow(enabled).then(renderAiBlockFrame);
        },
      },
      {
        kind: "slider",
        label: t.aiBlockRadius(),
        value: manager.aiBlockRadius,
        min: 0,
        max: 24,
        step: 1,
        valueSuffix: "px",
        editable: true,
        inputStep: 1,
        onChange: (value: number) => {
          void manager.setAiBlockRadius(value);
        },
      },
    ]);
  };
  renderAiBlockFrame();
  aiPanel.appendChild(aiBlockFrame.section);

  // Sent message appearance (style preset + colour).
  const aiUserMsg = createRenderableSection(t.aiSectionSentMessage());
  const renderAiUserMsg = (): void => {
    aiUserMsg.body.replaceChildren();
    renderPanelWidgets(aiUserMsg.body, [
      {
        kind: "select",
        label: t.aiUserMsgStyle(),
        value: manager.aiUserMsgStyle,
        groups: [
          {
            label: "",
            options: [
              { value: "terminal", label: t.aiUserMsgTerminal() },
              { value: "bubble", label: t.aiUserMsgBubble() },
              { value: "plain", label: t.aiUserMsgPlain() },
            ],
          },
        ],
        onChange: (value: string) => {
          void manager.setAiUserMsgStyle(value).then(renderAiUserMsg);
        },
      },
    ]);
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiUserMsgHint();
    aiUserMsg.body.appendChild(intro);
    appendColorPickerSection(
      aiUserMsg.body,
      t.aiUserMsgColor(),
      manager.aiUserMsgColor,
      (color) => {
        void manager.setAiUserMsgColor(color).then(renderAiUserMsg);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
  };
  renderAiUserMsg();
  aiPanel.appendChild(aiUserMsg.section);

  // Bold / italic colours in AI reply blocks.
  const aiEmphasis = createRenderableSection(t.aiSectionReplyColors());
  const renderAiEmphasis = (): void => {
    aiEmphasis.body.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiReplyEmphasisHint();
    aiEmphasis.body.appendChild(intro);
    appendColorPickerSection(
      aiEmphasis.body,
      t.aiStrongColor(),
      manager.aiStrongColor,
      (color) => {
        void manager.setAiStrongColor(color).then(renderAiEmphasis);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      aiEmphasis.body,
      t.aiEmColor(),
      manager.aiEmColor,
      (color) => {
        void manager.setAiEmColor(color).then(renderAiEmphasis);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
  };
  renderAiEmphasis();
  aiPanel.appendChild(aiEmphasis.section);

  // Chat input box appearance (border color, background color, background opacity).
  const aiInputAppearance = createRenderableSection(t.aiSectionInputBox());
  const renderAiInputAppearance = (): void => {
    aiInputAppearance.body.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiInputAppearanceHint();
    aiInputAppearance.body.appendChild(intro);
    appendColorPickerSection(
      aiInputAppearance.body,
      t.aiInputBorderColor(),
      manager.aiInputBorderColor,
      (color) => {
        void manager.setAiInputBorderColor(color).then(renderAiInputAppearance);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      aiInputAppearance.body,
      t.aiInputBackgroundColor(),
      manager.aiInputBackgroundColor,
      (color) => {
        void manager.setAiInputBackgroundColor(color).then(renderAiInputAppearance);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    renderPanelWidgets(aiInputAppearance.body, [
      {
        kind: "slider",
        label: t.aiInputBackgroundOpacity(),
        value: manager.aiInputBackgroundOpacity,
        min: 10,
        max: 100,
        step: 1,
        valueSuffix: "%",
        editable: true,
        inputStep: 1,
        onChange: (value: number) => {
          void manager.setAiInputBackgroundOpacity(value);
        },
      },
    ]);
  };
  renderAiInputAppearance();
  aiPanel.appendChild(aiInputAppearance.section);

  // Pop-up menu appearance (agent switcher + @-mention list): border, background,
  // and text color — the last one matters when the default gray is too faint
  // against a custom background set above.
  const aiMenuAppearance = createRenderableSection(t.aiSectionMenus());
  const renderAiMenuAppearance = (): void => {
    aiMenuAppearance.body.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiMenuAppearanceHint();
    aiMenuAppearance.body.appendChild(intro);
    appendColorPickerSection(
      aiMenuAppearance.body,
      t.aiMenuBorderColor(),
      manager.aiMenuBorderColor,
      (color) => {
        void manager.setAiMenuBorderColor(color).then(renderAiMenuAppearance);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      aiMenuAppearance.body,
      t.aiMenuBackgroundColor(),
      manager.aiMenuBackgroundColor,
      (color) => {
        void manager.setAiMenuBackgroundColor(color).then(renderAiMenuAppearance);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      aiMenuAppearance.body,
      t.aiMenuTextColor(),
      manager.aiMenuTextColor,
      (color) => {
        void manager.setAiMenuTextColor(color).then(renderAiMenuAppearance);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
  };
  renderAiMenuAppearance();
  aiPanel.appendChild(aiMenuAppearance.section);

  // Queue card + session ("Ready") drawer above the input: one shared
  // background color/opacity setting, same card idiom for both.
  const aiPanelAppearance = createRenderableSection(t.aiSectionPanels());
  const renderAiPanelAppearance = (): void => {
    aiPanelAppearance.body.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiPanelAppearanceHint();
    aiPanelAppearance.body.appendChild(intro);
    appendColorPickerSection(
      aiPanelAppearance.body,
      t.aiPanelBackgroundColor(),
      manager.aiPanelBackgroundColor,
      (color) => {
        void manager.setAiPanelBackgroundColor(color).then(renderAiPanelAppearance);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    renderPanelWidgets(aiPanelAppearance.body, [
      {
        kind: "slider",
        label: t.aiPanelBackgroundOpacity(),
        value: manager.aiPanelBackgroundOpacity,
        min: 10,
        max: 100,
        step: 1,
        valueSuffix: "%",
        editable: true,
        inputStep: 1,
        onChange: (value: number) => {
          void manager.setAiPanelBackgroundOpacity(value);
        },
      },
    ]);
  };
  renderAiPanelAppearance();
  aiPanel.appendChild(aiPanelAppearance.section);

  const notebookPanel = document.createElement("div");
  const renderNotebookPanel = (): void => {
    notebookPanel.replaceChildren();

    const autosaveSection = createSection(t.autoReloadSaveSection());
    renderPanelWidgets(autosaveSection, [
      {
        kind: "toggle",
        label: t.autoReloadDefault(),
        title: t.autoReloadDefaultTitle(),
        value: manager.autoReloadDefault,
        onChange: (enabled: boolean) => {
          void manager.setAutoReloadDefault(enabled);
        },
      },
      {
        kind: "select",
        label: t.autosaveNotebook(),
        value: String(manager.autosaveInterval),
        groups: [
          {
            label: "",
            options: AUTOSAVE_CHOICES.map((n) => ({ value: String(n), label: `${n}s` })),
          },
        ],
        onChange: (value: string) => {
          // Notebook & Markdown share the one docmanager timer; re-render the
          // Markdown panel so its dropdown reflects the same new value.
          void manager.setAutosaveInterval(Number(value)).then(renderMarkdownPanel);
        },
      },
    ]);
    const autosaveHint = document.createElement("p");
    autosaveHint.className = "jp-KuusiDefaultOpeners-intro";
    autosaveHint.textContent = t.autosaveSharedHint();
    autosaveSection.appendChild(autosaveHint);
    notebookPanel.appendChild(autosaveSection);

    const cellColorsSection = createSection(t.cellColorsSection());
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.cellColorsHint();
    cellColorsSection.appendChild(intro);
    appendColorPickerSection(
      cellColorsSection,
      t.cellBarColor(),
      manager.cellBarColor,
      (color) => {
        void manager.setCellBarColor(color).then(renderNotebookPanel);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      cellColorsSection,
      t.cellBarEditColor(),
      manager.cellBarEditColor,
      (color) => {
        void manager.setCellBarEditColor(color).then(renderNotebookPanel);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      cellColorsSection,
      t.cellBorderColor(),
      manager.cellBorderColor,
      (color) => {
        void manager.setCellBorderColor(color).then(renderNotebookPanel);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    notebookPanel.appendChild(cellColorsSection);
  };
  renderNotebookPanel();

  // Markdown: auto-reload default (Markdown), plus the cursor-line style and
  // colour that used to live in the editor's "⋯" menu.
  const markdownPanel = document.createElement("div");
  const renderMarkdownPanel = (): void => {
    markdownPanel.replaceChildren();

    const autosaveSection = createSection(t.autoReloadSaveSection());
    renderPanelWidgets(autosaveSection, [
      {
        kind: "toggle",
        label: t.autoReloadDefault(),
        title: t.autoReloadMarkdownTitle(),
        value: manager.markdownAutoReloadDefault,
        onChange: (enabled: boolean) => {
          void manager.setMarkdownAutoReloadDefault(enabled);
        },
      },
      {
        kind: "select",
        label: t.autosaveMarkdown(),
        value: String(manager.autosaveInterval),
        groups: [
          {
            label: "",
            options: AUTOSAVE_CHOICES.map((n) => ({ value: String(n), label: `${n}s` })),
          },
        ],
        onChange: (value: string) => {
          // Shared with Notebook (one docmanager timer); keep that panel in sync.
          void manager.setAutosaveInterval(Number(value)).then(renderNotebookPanel);
        },
      },
    ]);
    const mdAutosaveHint = document.createElement("p");
    mdAutosaveHint.className = "jp-KuusiDefaultOpeners-intro";
    mdAutosaveHint.textContent = t.autosaveSharedHint();
    autosaveSection.appendChild(mdAutosaveHint);
    markdownPanel.appendChild(autosaveSection);

    const lineNumberSection = createSection(t.lineNumberHighlight());
    const controls = document.createElement("div");
    lineNumberSection.appendChild(controls);
    const current = getActiveLineSettings();
    renderPanelWidgets(controls, [
      {
        kind: "choice",
        value: current.style,
        options: (
          [
            ["default", t.lineStyleDefault()],
            ["highlight", t.lineStyleHighlight()],
            ["bold", t.lineStyleBold()],
            ["bar", t.lineStyleBar()],
            ["off", t.lineStyleOff()],
          ] as const
        ).map(([value, label]) => ({ value, label, title: label })),
        onChange: (value) => {
          setActiveLineSettings({ style: value as ActiveLineStyle });
          renderMarkdownPanel();
        },
      },
      {
        kind: "color",
        sectionLabel: t.lineNumberColor(),
        value: current.color,
        swatches: APPEARANCE_COLOR_SWATCHES,
        includeDefaultSwatch: true,
        onChange: (color) => {
          setActiveLineSettings({ color });
        },
      },
    ]);
    markdownPanel.appendChild(lineNumberSection);
  };
  renderMarkdownPanel();

  const versionRefs = createKuusiVersionPanel(t);
  // A status chip (and the upgrade command) under the two version rows.
  const versionStatus = document.createElement("div");
  versionStatus.className = "jp-KuusiSettings-versionStatus";
  // The two version rows form a card; the panel itself fills the page.
  const versionCard = document.createElement("div");
  versionCard.className = "jp-KuusiSettings-versionCard";
  while (versionRefs.panel.firstChild) {
    versionCard.appendChild(versionRefs.panel.firstChild);
  }
  // Version now also carries Upgrade and Repository (their own tabs are gone).
  const upgradeSection = createKuusiUpgradePanel(t, app);
  const repositorySection = createKuusiRepositoryPanel(t);
  versionRefs.panel.append(
    versionCard,
    versionStatus,
    createSectionHeading(t.upgrade()),
    upgradeSection,
    createSectionHeading(t.repository()),
    repositorySection,
  );

  // Community now also carries the Feedback form (its own tab is gone).
  const communityPanel = createKuusiCommunityPanel(t);
  communityPanel.append(
    createSectionHeading(t.feedback()),
    createKuusiFeedbackPanel(t),
  );

  const aboutPanel = createKuusiAboutPanel(t);

  const panels: Record<SettingsSection, HTMLElement> = {
    openers: openersPanel,
    notebook: notebookPanel,
    markdown: markdownPanel,
    ai: aiPanel,
    version: versionRefs.panel,
    community: communityPanel,
    about: aboutPanel,
  };

  for (const sectionPanel of Object.values(panels)) {
    sectionPanel.classList.add("jp-KuusiSettings-sectionPanel");
    sectionPanel.hidden = true;
    panel.appendChild(sectionPanel);
  }

  const tabButtons = new Map<SettingsSection, HTMLButtonElement>();

  const syncVersionPanel = (): void => {
    const state = getKuusiVersionState();
    applyKuusiVersionDisplay(
      versionRefs.latestValueEl,
      versionRefs.versionTabBadge,
      state,
      t,
    );

    const update = Boolean(state.latest) && compareVersions(state.latest!, KUUSI_VERSION) > 0;
    const chip = document.createElement("span");
    chip.className = `jp-KuusiSettings-chip ${
      !state.latest ? "is-unknown" : update ? "is-update" : "is-ok"
    }`;
    chip.textContent = !state.latest
      ? t.latestUnavailable()
      : update
        ? t.newVersionAvailable()
        : t.upToDate();
    versionStatus.replaceChildren(chip);

    if (update) {
      const hint = document.createElement("div");
      hint.className = "jp-KuusiSettings-updateHint";
      const lead = document.createElement("span");
      lead.textContent = `${t.updateWith()}`;
      const code = document.createElement("code");
      code.textContent = KUUSI_PIP_UPGRADE;
      const more = document.createElement("button");
      more.type = "button";
      more.className = "jp-KuusiSettings-linkBtn";
      more.textContent = `${t.howToUpgrade()} →`;
      more.addEventListener("click", (event) => {
        event.stopPropagation();
        upgradeSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      hint.append(lead, code, more);
      versionStatus.appendChild(hint);
    }
  };

  const unsubscribeVersion = subscribeKuusiVersionState(() => {
    syncVersionPanel();
  });
  if (!hostActions().markdownOnly) {
    void refreshKuusiLatestVersion();
  }

  const setSection = (section: SettingsSection): void => {
    const alreadyActive = lastSettingsSection === section;
    lastSettingsSection = section;
    tabButtons.forEach((button, id) => {
      const isActive = id === section;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-selected", isActive ? "true" : "false");
    });

    for (const [id, sectionPanel] of Object.entries(panels) as Array<
      [SettingsSection, HTMLElement]
    >) {
      sectionPanel.hidden = id !== section;
    }

    if (section === "version" && !alreadyActive) {
      syncVersionPanel();
      void refreshKuusiLatestVersion();
    }
  };

  settingsSections().forEach(({ id, label, icon, versionTab }) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "jp-KuusiSecondaryMenu-tab";
    tab.setAttribute("role", "tab");
    tab.setAttribute(
      "aria-selected",
      id === lastSettingsSection ? "true" : "false",
    );

    if (icon) {
      const iconEl = icon.element({
        tag: "span",
        className: "jp-KuusiSecondaryMenu-tabIcon",
        width: "16px",
        height: "16px",
      });
      tab.appendChild(iconEl);
    }

    const labelEl = document.createElement("span");
    labelEl.className = "jp-KuusiSecondaryMenu-tabLabel";
    labelEl.textContent = label(t);
    tab.appendChild(labelEl);

    if (versionTab) {
      tab.appendChild(versionRefs.versionTabBadge);
    }

    tab.classList.toggle("is-active", id === lastSettingsSection);
    const activate = (event: Event) => {
      event.stopPropagation();
      setSection(id);
    };
    // Not "mouseenter": the dialog may open right under a mouse that is still.
    tab.addEventListener("mousemove", (event) => {
      if ((event.movementX || event.movementY) && lastSettingsSection !== id) {
        activate(event);
      }
    });
    tab.addEventListener("focus", activate);
    tab.addEventListener("click", activate);
    tabButtons.set(id, tab);
    nav.appendChild(tab);
  });

  body.append(nav, panel);
  card.appendChild(body);
  setSection(lastSettingsSection);

  const widget = new Widget();
  widget.addClass("jp-KuusiSettings-dialogBody");
  widget.node.appendChild(card);

  return {
    widget,
    dispose: () => {
      unsubscribeVersion();
    },
  };
};

export const showKuusiSettingsDialog = async (
  manager: DefaultOpenersManager,
  t: KuusiTranslator,
  app: JupyterFrontEnd,
  section?: string,
): Promise<void> => {
  await manager.ready();
  const wanted = settingsSections().find(({ id }) => id === section);
  if (wanted) {
    lastSettingsSection = wanted.id;
  }

  const { widget, dispose } = createSettingsShell(manager, t, app);

  try {
    await showDialog({
      title: t.kuusiSettings(),
      body: widget,
      // A plain (grey) Close rather than the primary blue button, and focus on
      // the active tab so the button does not open with a heavy focus ring.
      buttons: [Dialog.cancelButton({ label: t.close() })],
      focusNodeSelector: ".jp-KuusiSecondaryMenu-tab.is-active",
    });
  } finally {
    dispose();
  }
};
