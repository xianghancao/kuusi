import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { IToolbarWidgetRegistry } from "@jupyterlab/apputils";
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { TranslationBundle } from "@jupyterlab/translation";
import { Widget } from "@lumino/widgets";

import {
  FACTORY_KUUSI_MARKDOWN_BOOK,
  FACTORY_KUUSI_MARKDOWN_MIND_MAP,
  FACTORY_KUUSI_MARKDOWN_SLIDES,
  FACTORY_KUUSI_NOTEBOOK,
  FACTORY_KUUSI_NOTEBOOK_ARTICLE,
  FACTORY_KUUSI_NOTEBOOK_BOOK,
  FACTORY_KUUSI_NOTEBOOK_SLIDES,
  FACTORY_MARKDOWN_PREVIEW,
} from "./defaultOpeners/constants";
import {
  relayoutDocumentToolbar,
} from "./documentToolbarLayout";
import { getKuusiBundle } from "./kuusiI18n";
import {
  getWorkspaceSpecForPath,
  isEditorFactory,
  renderViewForFactory,
  resolveWorkspacePath,
  translateRenderViewSpec,
  type KuusiRenderViewId,
  type KuusiRenderViewSpec,
  type KuusiWorkspaceKind,
  type KuusiWorkspaceSpec,
} from "./kuusiRenderViews";
import {
  onDefaultOpenersStateChanged,
  shouldUseKuusiForMarkdown,
  shouldUseKuusiForNotebook,
} from "./defaultOpeners/defaultOpenersState";
import {
  isSingleDocumentMode,
  splitState,
  SHOW_KUUSI_EDITOR_COMMAND,
  switcherOrigin,
  SWITCH_KUUSI_RENDER_VIEW_COMMAND,
  TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND,
} from "./kuusiCommands";
import {
  isRenderViewEnabled,
  onEnabledRenderViewsChanged,
  onRenderViewOrderChanged,
} from "./renderViewOrder";

export const KUUSI_RENDER_VIEW_SWITCHER_ITEM = "kuusi-render-view-switcher";

/** Two panes with a divider — the split toggle glyph. */
const SPLIT_ICON_SVG =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" ' +
  'stroke="currentColor" stroke-width="1.4" aria-hidden="true">' +
  '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/>' +
  '<line x1="8" y1="2.5" x2="8" y2="13.5"/></svg>';

const switchersByDocument = new WeakMap<
  IDocumentWidget,
  KuusiRenderViewSwitcherWidget
>();

/** Key of the segment the thumb sits on: a view id, or "source" for the editor. */
type ActiveKey = KuusiRenderViewId | "source";

export class KuusiRenderViewSwitcherWidget extends Widget {
  private _buttons = new Map<KuusiRenderViewId, HTMLButtonElement>();

  private _sourceButton: HTMLButtonElement | null = null;

  private _splitButton: HTMLButtonElement;

  /** Where the highlight came from (set once, on the first sync). */
  private _fromKey: string | null | undefined;

  private _placed = false;

  private _thumb: HTMLDivElement;

  private _group: HTMLDivElement;

  private _sync: (() => void) | null = null;

  private _activeKey: ActiveKey | null = null;

  private _getPath: (() => string) | null = null;

  private _factory: string | null = null;

  private _resizeObserver: ResizeObserver | null = null;

  private _themeObserver: MutationObserver | null = null;

  constructor(private _app: JupyterFrontEnd) {
    super();
    this.addClass("jp-KuusiRenderViewSwitcher");
    this.addClass("jp-KuusiMarkdownViewSwitcher");

    this._group = document.createElement("div");
    this._group.className =
      "jp-KuusiRenderViewSwitcher-group jp-KuusiMarkdownViewSwitcher-group";
    this._group.setAttribute("role", "group");
    const trans = getKuusiBundle();
    this._group.setAttribute("aria-label", trans.__("Render view"));

    this._thumb = document.createElement("div");
    this._thumb.className = "jp-KuusiRenderViewSwitcher-thumb";
    this._thumb.setAttribute("aria-hidden", "true");
    this._group.appendChild(this._thumb);

    this.node.appendChild(this._group);

    // Split toggle sits just outside the segmented pill: a separate control,
    // not one of the view segments. It opens the complementary pane (editor ⇄
    // view) or closes it. Hidden in single-document mode, which cannot split.
    this._splitButton = document.createElement("button");
    this._splitButton.type = "button";
    this._splitButton.className = "jp-KuusiRenderViewSwitcher-split";
    this._splitButton.setAttribute("aria-pressed", "false");
    this._splitButton.innerHTML = SPLIT_ICON_SVG;
    this._splitButton.addEventListener("click", () => {
      const path = this._getPath?.();

      if (!path) {
        return;
      }

      void this._app.commands.execute(TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND, {
        path,
        factory: this._factory ?? undefined,
      });
    });
    this.node.appendChild(this._splitButton);

    // The thumb is measured, so it has to be measured again whenever the
    // buttons change size: a theme switch changes fonts and can briefly hide
    // the toolbar, and a pass taken then left a zero-width thumb with the
    // (white) active label on a white pill.
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => {
        this._positionThumb(this._activeKey);
      });
      this._resizeObserver.observe(this._group);
    }

    if (typeof MutationObserver !== "undefined") {
      this._themeObserver = new MutationObserver(() => {
        requestAnimationFrame(() => this._positionThumb(this._activeKey));
      });
      this._themeObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-jp-theme-name", "data-jp-theme-light"],
      });
    }
  }

  dispose(): void {
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._themeObserver?.disconnect();
    this._themeObserver = null;
    super.dispose();
  }

  /** Re-run path/factory visibility sync after dock settle. */
  refresh(): void {
    this._sync?.();
  }

  bindSync(sync: () => void): void {
    this._sync = sync;
  }

  setViews(
    views: KuusiRenderViewSpec[],
    getWorkspacePath: () => string,
    getActiveViewId: () => KuusiRenderViewId | null,
    options: {
      kind: KuusiWorkspaceKind;
      factory: string;
    },
  ): void {
    this._buttons.clear();
    this._sourceButton = null;
    this._getPath = getWorkspacePath;
    this._factory = options.factory;

    while (this._group.childNodes.length > 1) {
      this._group.removeChild(this._group.lastChild!);
    }

    const trans = getKuusiBundle();

    // The source segment leads the group, named after the document kind. It is
    // how you get back to the editor from a view, and the first half of the
    // unified Markdown/Notebook + views switch the user asked for.
    const sourceButton = document.createElement("button");
    sourceButton.type = "button";
    sourceButton.className =
      "jp-KuusiRenderViewSwitcher-button jp-KuusiMarkdownViewSwitcher-button";
    sourceButton.textContent =
      options.kind === "notebook" ? trans.__("Notebook") : trans.__("Markdown");
    sourceButton.title = sourceButton.textContent;
    this._sourceButton = sourceButton;
    sourceButton.addEventListener("click", () => {
      const path = getWorkspacePath();
      switcherOrigin.key = "editor";

      if (path) {
        void this._app.commands.execute(SHOW_KUUSI_EDITOR_COMMAND, { path });
      }
    });
    this._group.appendChild(sourceButton);

    views.forEach((view) => {
      const localized = translateRenderViewSpec(view, trans);
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "jp-KuusiRenderViewSwitcher-button jp-KuusiMarkdownViewSwitcher-button";
      button.textContent = localized.label;
      button.title = localized.title;
      button.setAttribute("aria-pressed", "false");
      button.dataset.viewId = view.id;

      button.addEventListener("click", () => {
        const path = getWorkspacePath();

        if (!path) {
          return;
        }

        void this._app.commands.execute(SWITCH_KUUSI_RENDER_VIEW_COMMAND, {
          path,
          viewId: view.id,
        });
      });

      this._buttons.set(view.id, button);
      this._group.appendChild(button);
    });

    this._syncSplitButton();
    this.syncActiveView(getActiveViewId());
  }

  /** Reflect whether this document is split, and hide the toggle when single-document mode can't split. */
  private _syncSplitButton(): void {
    const trans = getKuusiBundle();
    this._splitButton.hidden = isSingleDocumentMode(this._app);
    const path = this._getPath?.() ?? "";
    const open = path ? splitState.isOpen(path) : false;
    this._splitButton.classList.toggle("is-active", open);
    this._splitButton.setAttribute("aria-pressed", open ? "true" : "false");
    this._splitButton.title = open
      ? trans.__("Close the second pane")
      : trans.__("Split editor and view");
  }

  syncActiveView(viewId: KuusiRenderViewId | null): void {
    if (this._fromKey === undefined) {
      this._fromKey = switcherOrigin.key;
    }

    switcherOrigin.key = viewId ?? "editor";

    const activeKey: ActiveKey = viewId ?? "source";
    this._activeKey = activeKey;
    this._buttons.forEach((button, id) => {
      const active = id === viewId;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    if (this._sourceButton) {
      const active = viewId === null;
      this._sourceButton.classList.toggle("is-active", active);
      this._sourceButton.setAttribute("aria-pressed", active ? "true" : "false");
    }

    this._syncSplitButton();
    requestAnimationFrame(() => this._positionThumb(activeKey));
  }

  private _buttonForKey(key: ActiveKey | null): HTMLButtonElement | null {
    if (key === null) {
      return null;
    }

    if (key === "source") {
      return this._sourceButton;
    }

    return this._buttons.get(key) ?? null;
  }

  private _positionThumb(key: ActiveKey | null): void {
    const button = this._buttonForKey(key);

    if (!button) {
      this._thumb.style.opacity = "0";
      return;
    }

    const groupRect = this._group.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();

    // Hidden or not laid out yet: keep the last position; the resize observer
    // measures again once the buttons have a size.
    if (buttonRect.width === 0 || buttonRect.height === 0) {
      return;
    }

    // First placement of a new switcher: start from where the highlight was on
    // the previous page, then slide to this one.
    if (!this._placed) {
      this._placed = true;
      const fromButton =
        this._fromKey === "editor" || this._fromKey === "source"
          ? this._sourceButton
          : this._fromKey
            ? (this._buttons.get(this._fromKey as KuusiRenderViewId) ?? null)
            : null;
      const from = fromButton?.getBoundingClientRect();

      if (from && from.width > 0 && fromButton !== button) {
        const thumb = this._thumb;
        thumb.style.transition = "none";
        thumb.style.opacity = "1";
        thumb.style.width = `${from.width}px`;
        thumb.style.height = `${from.height}px`;
        thumb.style.transform = `translate(${from.left - groupRect.left}px, ${from.top - groupRect.top}px)`;
        void thumb.offsetWidth;
        thumb.style.transition = "";
      }
    }

    this._thumb.style.opacity = "1";
    this._thumb.style.width = `${buttonRect.width}px`;
    this._thumb.style.height = `${buttonRect.height}px`;
    this._thumb.style.transform = `translate(${buttonRect.left - groupRect.left}px, ${buttonRect.top - groupRect.top}px)`;
  }
}

/** When path is empty at first paint, still resolve workspace from the factory. */
const inferWorkspaceSpecForFactory = (
  factoryName: string,
): KuusiWorkspaceSpec | null => {
  const markdownFactories = new Set([
    FACTORY_MARKDOWN_PREVIEW,
    FACTORY_KUUSI_MARKDOWN_BOOK,
    FACTORY_KUUSI_MARKDOWN_MIND_MAP,
    FACTORY_KUUSI_MARKDOWN_SLIDES,
  ]);
  if (markdownFactories.has(factoryName)) {
    return getWorkspaceSpecForPath("doc.md");
  }

  const notebookFactories = new Set([
    FACTORY_KUUSI_NOTEBOOK,
    FACTORY_KUUSI_NOTEBOOK_ARTICLE,
    FACTORY_KUUSI_NOTEBOOK_BOOK,
    FACTORY_KUUSI_NOTEBOOK_SLIDES,
  ]);
  if (notebookFactories.has(factoryName)) {
    return getWorkspaceSpecForPath("doc.ipynb");
  }

  return null;
};

const shouldShowRenderSwitcher = (
  workspacePath: string,
  widgetFactory: string,
): boolean => {
  const spec =
    getWorkspaceSpecForPath(workspacePath) ??
    inferWorkspaceSpecForFactory(widgetFactory);

  // The source editor now carries the group too (source segment highlighted),
  // so editor factories are no longer excluded — only non-Kuusi files are.
  if (!spec) {
    return false;
  }

  // On the source editor's own toolbar, follow the "Use Kuusi for Notebook /
  // Markdown" setting (Settings → Default files): off hides the switcher there.
  // Render-view toolbars keep it so a view can always switch back to source.
  if (isEditorFactory(spec, widgetFactory)) {
    const enabled =
      spec.kind === "notebook"
        ? shouldUseKuusiForNotebook()
        : shouldUseKuusiForMarkdown();

    if (!enabled) {
      return false;
    }
  }

  return spec.renderViews.length >= 1;
};

const bindRenderViewSwitcher = (
  app: JupyterFrontEnd,
  widget: IDocumentWidget,
  factoryName: string,
  switcher: KuusiRenderViewSwitcherWidget,
): void => {
  const workspacePath = (): string =>
    resolveWorkspacePath(widget.context.path, factoryName);

  const sync = (): void => {
    const path = workspacePath();
    const visible = shouldShowRenderSwitcher(path, factoryName);
    switcher.setHidden(!visible);

    if (!visible) {
      return;
    }

    const spec =
      getWorkspaceSpecForPath(path) ??
      inferWorkspaceSpecForFactory(factoryName);

    if (!spec) {
      return;
    }

    // Null on the source editor's own toolbar (no render view for that factory):
    // the source segment lights instead of a view.
    const activeId = renderViewForFactory(spec, factoryName)?.id ?? null;

    // Keep the currently open view visible even if it was disabled in Settings.
    const shown = spec.renderViews.filter(
      (view) => isRenderViewEnabled(view.id) || view.id === activeId,
    );

    switcher.setViews(
      shown,
      () => workspacePath() || path,
      () => renderViewForFactory(spec, factoryName)?.id ?? null,
      { kind: spec.kind, factory: factoryName },
    );
    switcher.syncActiveView(activeId);
  };

  switcher.bindSync(sync);
  sync();
  widget.context.pathChanged.connect(sync);

  const onCommandChanged = (): void => {
    sync();
  };

  app.commands.commandChanged.connect(onCommandChanged);
  const onViewsChanged = (): void => {
    sync();
    relayoutDocumentToolbar(widget);
  };
  const orderSub = onRenderViewOrderChanged(onViewsChanged);
  const enabledSub = onEnabledRenderViewsChanged(onViewsChanged);
  // "Use Kuusi for Notebook / Markdown" (Default files) toggles the switcher's
  // presence on the source editor toolbar; re-sync when it changes.
  const openersSub = onDefaultOpenersStateChanged(onViewsChanged);

  // Re-sync after the document is revealed — path / layout may not be ready
  // at the first toolbar factory call, which can leave the switcher hidden.
  const revealed = (widget as { revealed?: Promise<void> }).revealed;
  if (revealed) {
    void revealed.then(() => {
      if (!widget.isDisposed) {
        sync();
        relayoutDocumentToolbar(widget);
      }
    });
  }

  widget.disposed.connect(() => {
    widget.context.pathChanged.disconnect(sync);
    app.commands.commandChanged.disconnect(onCommandChanged);
    orderSub.disconnect();
    enabledSub.disconnect();
    openersSub.disconnect();
  });
};

const isRenderViewSwitcher = (
  widget: Widget,
): widget is KuusiRenderViewSwitcherWidget =>
  // Prefer classList — federated bundles can load duplicate class copies so
  // `instanceof` fails across chunks.
  widget.node.classList.contains("jp-KuusiRenderViewSwitcher") ||
  widget instanceof KuusiRenderViewSwitcherWidget;

const findRenderViewSwitcher = (
  widget: IDocumentWidget,
): KuusiRenderViewSwitcherWidget | null => {
  const layout = widget.toolbar.layout;
  if (!layout || !("widgets" in layout)) {
    return null;
  }

  for (const child of (layout as { widgets: readonly Widget[] }).widgets) {
    if (isRenderViewSwitcher(child)) {
      return child;
    }
  }

  // ReactiveToolbar may have parked the switcher in the overflow popup.
  const parked = widget.toolbar.node.querySelector(
    ".jp-KuusiRenderViewSwitcher, .jp-KuusiMarkdownViewSwitcher",
  );
  if (!(parked instanceof HTMLElement)) {
    return null;
  }

  for (const child of (layout as { widgets: readonly Widget[] }).widgets) {
    if (child.node.contains(parked) || child.node === parked) {
      return isRenderViewSwitcher(child) ? child : null;
    }
  }

  return null;
};

export const createKuusiRenderViewSwitcher = (
  app: JupyterFrontEnd,
  widget: IDocumentWidget,
  factoryName: string,
): KuusiRenderViewSwitcherWidget => {
  const existing = switchersByDocument.get(widget);
  if (existing && !existing.isDisposed) {
    existing.refresh();
    return existing;
  }

  const switcher = new KuusiRenderViewSwitcherWidget(app);
  switchersByDocument.set(widget, switcher);
  bindRenderViewSwitcher(app, widget, factoryName, switcher);
  widget.disposed.connect(() => {
    switchersByDocument.delete(widget);
  });
  return switcher;
};

/**
 * Force the switcher onto the main toolbar (not overflow) and visible.
 * Safe to call repeatedly after view switches / dock resizes.
 */
export const pinKuusiRenderViewSwitcher = (
  widget: IDocumentWidget,
  rank = 0,
): void => {
  if (widget.isDisposed) {
    return;
  }

  const switcher =
    switchersByDocument.get(widget) ?? findRenderViewSwitcher(widget);
  if (!switcher || switcher.isDisposed) {
    return;
  }

  switchersByDocument.set(widget, switcher);
  switcher.setHidden(false);
  switcher.refresh();

  const names = Array.from(widget.toolbar.names());
  const onToolbar = names.includes(KUUSI_RENDER_VIEW_SWITCHER_ITEM);
  if (!onToolbar || switcher.parent !== widget.toolbar) {
    widget.toolbar.insertItem(rank, KUUSI_RENDER_VIEW_SWITCHER_ITEM, switcher);
  }

  relayoutDocumentToolbar(widget);
};

/** Insert the render view switcher on a document toolbar (right-hand render panels). */
export const ensureKuusiRenderViewSwitcherOnToolbar = (
  app: JupyterFrontEnd,
  widget: IDocumentWidget,
  factoryName: string,
  rank = 0,
): void => {
  const names = Array.from(widget.toolbar.names());
  const known = switchersByDocument.get(widget);

  if (known && !known.isDisposed) {
    pinKuusiRenderViewSwitcher(widget, rank);
    return;
  }

  if (names.includes(KUUSI_RENDER_VIEW_SWITCHER_ITEM)) {
    findRenderViewSwitcher(widget)?.refresh();
    pinKuusiRenderViewSwitcher(widget, rank);
    return;
  }

  const switcher = createKuusiRenderViewSwitcher(app, widget, factoryName);
  widget.toolbar.insertItem(rank, KUUSI_RENDER_VIEW_SWITCHER_ITEM, switcher);
  pinKuusiRenderViewSwitcher(widget, rank);
};

export const registerKuusiRenderViewSwitcherToolbars = (
  app: JupyterFrontEnd,
  toolbarRegistry: IToolbarWidgetRegistry,
  _trans: TranslationBundle,
  factoryNames: string[],
): void => {
  factoryNames.forEach((factoryName) => {
    toolbarRegistry.addFactory<IDocumentWidget>(
      factoryName,
      KUUSI_RENDER_VIEW_SWITCHER_ITEM,
      (widget) => createKuusiRenderViewSwitcher(app, widget, factoryName),
    );
  });
};
