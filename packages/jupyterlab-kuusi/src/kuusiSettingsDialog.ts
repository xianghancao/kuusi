import { Dialog, showDialog } from "@jupyterlab/apputils";
import type { LabIcon } from "@jupyterlab/ui-components";
import { Widget } from "@lumino/widgets";
import type { DefaultOpenersManager } from "./defaultOpeners/defaultOpenersManager";
import { aiChatIcon } from "./ai/aiIcon";
import {
  kuusiLauncherMarkdownIcon,
  kuusiLauncherNotebookIcon,
} from "./launcherIcons";
import { createDefaultOpenersPanel } from "./defaultOpeners/openersPanel";
import { renderPanelWidgets } from "./panelWidgets";
import { AI_BACKENDS } from "./ai/aiBackends";
import { AUTOSAVE_CHOICES } from "./ai/aiDefaults";
import { APPEARANCE_COLOR_SWATCHES, appendColorPickerSection } from "./colorPicker";
import {
  getActiveLineSettings,
  setActiveLineSettings,
  type ActiveLineStyle,
} from "./activeLineSettings";
import type { KuusiTranslator } from "./kuusiI18n";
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

/** A small sub-heading used where two old sections are now merged into one tab. */
const createSectionHeading = (text: string): HTMLElement => {
  const heading = document.createElement("h3");
  heading.className = "jp-KuusiSettings-sectionTitle";
  heading.textContent = text;
  return heading;
};

const createSettingsShell = (
  manager: DefaultOpenersManager,
  t: KuusiTranslator,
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
  // Default files).
  const aiPanel = document.createElement("div");
  const aiChatRow = document.createElement("div");
  aiChatRow.className = "jp-KuusiSettings-aiChatRow";
  renderPanelWidgets(aiChatRow, [
    {
      kind: "toggle",
      label: t.enableAiChat(),
      title: t.enableAiChatTitle(),
      value: manager.enableAiChat,
      onChange: (enabled: boolean) => {
        void manager.setEnableAiChat(enabled);
      },
    },
  ]);
  aiPanel.appendChild(aiChatRow);
  const aiDefaultsRow = document.createElement("div");
  aiDefaultsRow.className = "jp-KuusiSettings-aiDefaultsRow";
  renderPanelWidgets(aiDefaultsRow, [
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
  ]);
  aiPanel.appendChild(aiDefaultsRow);

  const aiSendRow = document.createElement("div");
  aiSendRow.className = "jp-KuusiSettings-aiSendRow";
  renderPanelWidgets(aiSendRow, [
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
  ]);
  const aiSendHint = document.createElement("p");
  aiSendHint.className = "jp-KuusiDefaultOpeners-intro";
  aiSendHint.textContent = t.aiSendModeTitle();
  aiSendRow.appendChild(aiSendHint);
  aiPanel.appendChild(aiSendRow);

  const aiActivityRow = document.createElement("div");
  aiActivityRow.className = "jp-KuusiSettings-aiActivityRow";
  renderPanelWidgets(aiActivityRow, [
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
  aiActivityRow.appendChild(aiActivityHint);
  aiPanel.appendChild(aiActivityRow);

  const aiTimestampsRow = document.createElement("div");
  aiTimestampsRow.className = "jp-KuusiSettings-aiTimestampsRow";
  renderPanelWidgets(aiTimestampsRow, [
    {
      kind: "toggle",
      label: t.aiShowTimestamps(),
      title: t.aiShowTimestampsTitle(),
      value: manager.aiShowTimestamps,
      onChange: (show: boolean) => {
        void manager.setAiShowTimestamps(show);
      },
    },
  ]);
  aiPanel.appendChild(aiTimestampsRow);

  const aiAutosaveRow = document.createElement("div");
  aiAutosaveRow.className = "jp-KuusiSettings-aiAutosaveRow";
  renderPanelWidgets(aiAutosaveRow, [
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
  aiAutosaveRow.appendChild(aiAutosaveHint);
  aiPanel.appendChild(aiAutosaveRow);

  // Insert ([+]) button appearance. Re-renders so the active colour swatch and
  // the live preview of the button update after each change.
  const aiInsertRow = document.createElement("div");
  aiInsertRow.className = "jp-KuusiSettings-aiInsertRow";
  const renderAiInsert = (): void => {
    aiInsertRow.replaceChildren();
    renderPanelWidgets(aiInsertRow, [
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
    aiInsertRow.appendChild(intro);
    appendColorPickerSection(
      aiInsertRow,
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
  aiPanel.appendChild(aiInsertRow);

  // Optional frame around each [+]-bearing reply block (border / shadow / radius).
  const aiBlockFrameRow = document.createElement("div");
  aiBlockFrameRow.className = "jp-KuusiSettings-aiBlockFrameRow";
  const renderAiBlockFrame = (): void => {
    aiBlockFrameRow.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiBlockFrameHint();
    aiBlockFrameRow.appendChild(intro);
    renderPanelWidgets(aiBlockFrameRow, [
      {
        kind: "toggle",
        label: t.aiBlockBorder(),
        value: manager.aiBlockBorder,
        onChange: (enabled: boolean) => {
          void manager.setAiBlockBorder(enabled).then(renderAiBlockFrame);
        },
      },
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
  aiPanel.appendChild(aiBlockFrameRow);

  // Sent message appearance (style preset + colour).
  const aiUserMsgRow = document.createElement("div");
  aiUserMsgRow.className = "jp-KuusiSettings-aiUserMsgRow";
  const renderAiUserMsg = (): void => {
    aiUserMsgRow.replaceChildren();
    renderPanelWidgets(aiUserMsgRow, [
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
    aiUserMsgRow.appendChild(intro);
    appendColorPickerSection(
      aiUserMsgRow,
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
  aiPanel.appendChild(aiUserMsgRow);

  // Bold / italic colours in AI reply blocks.
  const aiEmphasisRow = document.createElement("div");
  aiEmphasisRow.className = "jp-KuusiSettings-aiEmphasisRow";
  const renderAiEmphasis = (): void => {
    aiEmphasisRow.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.aiReplyEmphasisHint();
    aiEmphasisRow.appendChild(intro);
    appendColorPickerSection(
      aiEmphasisRow,
      t.aiStrongColor(),
      manager.aiStrongColor,
      (color) => {
        void manager.setAiStrongColor(color).then(renderAiEmphasis);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      aiEmphasisRow,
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
  aiPanel.appendChild(aiEmphasisRow);

  const notebookPanel = document.createElement("div");
  const renderNotebookPanel = (): void => {
    notebookPanel.replaceChildren();
    renderPanelWidgets(notebookPanel, [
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
    notebookPanel.appendChild(autosaveHint);
    const intro = document.createElement("p");
    intro.className = "jp-KuusiDefaultOpeners-intro";
    intro.textContent = t.cellColorsHint();
    notebookPanel.appendChild(intro);
    appendColorPickerSection(
      notebookPanel,
      t.cellBarColor(),
      manager.cellBarColor,
      (color) => {
        void manager.setCellBarColor(color).then(renderNotebookPanel);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      notebookPanel,
      t.cellBarEditColor(),
      manager.cellBarEditColor,
      (color) => {
        void manager.setCellBarEditColor(color).then(renderNotebookPanel);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
    appendColorPickerSection(
      notebookPanel,
      t.cellBorderColor(),
      manager.cellBorderColor,
      (color) => {
        void manager.setCellBorderColor(color).then(renderNotebookPanel);
      },
      APPEARANCE_COLOR_SWATCHES,
      { includeDefaultSwatch: true },
    );
  };
  renderNotebookPanel();

  // Markdown: auto-reload default (Markdown), plus the cursor-line style and
  // colour that used to live in the editor's "⋯" menu.
  const markdownPanel = document.createElement("div");
  const renderMarkdownPanel = (): void => {
    markdownPanel.replaceChildren();
    renderPanelWidgets(markdownPanel, [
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
    markdownPanel.appendChild(mdAutosaveHint);

    const section = document.createElement("div");
    section.className = "jp-KuusiMoreMenu-lineNumber";
    const heading = document.createElement("div");
    heading.className = "jp-KuusiMoreMenu-heading";
    heading.textContent = t.lineNumberHighlight();
    section.appendChild(heading);
    const controls = document.createElement("div");
    section.appendChild(controls);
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
    markdownPanel.appendChild(section);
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
  const upgradeSection = createKuusiUpgradePanel(t);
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
  void refreshKuusiLatestVersion();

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

  SETTINGS_SECTIONS.forEach(({ id, label, icon, versionTab }) => {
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
    tab.addEventListener("mouseenter", activate);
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
): Promise<void> => {
  await manager.ready();

  const { widget, dispose } = createSettingsShell(manager, t);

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
