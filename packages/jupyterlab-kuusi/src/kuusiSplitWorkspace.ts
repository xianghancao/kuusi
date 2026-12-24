import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { IDocumentManager } from "@jupyterlab/docmanager";
import type { DocumentRegistry, IDocumentWidget } from "@jupyterlab/docregistry";
import type { IEditorTracker } from "@jupyterlab/fileeditor";
import { type INotebookTracker } from "@jupyterlab/notebook";
import { MessageLoop } from "@lumino/messaging";
import { Widget } from "@lumino/widgets";

import {
  isSingleDocumentMode,
  splitState,
  switcherOrigin,
  OPEN_KUUSI_SPLIT_WORKSPACE_COMMAND,
  SHOW_KUUSI_EDITOR_COMMAND,
  SWITCH_KUUSI_RENDER_VIEW_COMMAND,
  TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND,
} from "./kuusiCommands";
import { scheduleDocumentToolbarRelayout } from "./documentToolbarLayout";
import {
  documentPathForRenderView,
  getWorkspaceKind,
  getWorkspaceSpec,
  getWorkspaceSpecForPath,
  type KuusiRenderViewId,
  type KuusiRenderViewSpec,
  type KuusiWorkspaceKind,
  type KuusiWorkspaceSpec,
} from "./kuusiRenderViews";
import { ensureKuusiRenderToolbarChrome } from "./renderExportButton";
import { getSplitViewOnOpen } from "./kuusiSplitOnOpen";

export {
  OPEN_KUUSI_SPLIT_WORKSPACE_COMMAND,
  SHOW_KUUSI_EDITOR_COMMAND,
  SWITCH_KUUSI_RENDER_VIEW_COMMAND,
  TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND,
} from "./kuusiCommands";

type WorkspaceCommandArgs = {
  path?: string;
  viewId?: KuusiRenderViewId;
  /** Factory of the widget the toggle was invoked from (editor or a view). */
  factory?: string;
};

/**
 * The one document manager, remembered at command registration so the toolbar
 * switcher can ask whether a document is currently split without threading the
 * manager through every toolbar factory.
 */
let moduleDocManager: IDocumentManager | null = null;

const isEditorPaneAttached = (
  docManager: IDocumentManager,
  spec: KuusiWorkspaceSpec,
  path: string,
): boolean => {
  const editor = docManager.findWidget(path, spec.editorFactory);
  return Boolean(editor && !editor.isDisposed && editor.isAttached);
};

/** True when both the source editor and a render view are open for this path. */
export const isKuusiSplitOpenForPath = (path: string): boolean => {
  if (!moduleDocManager) {
    return false;
  }

  const spec = getWorkspaceSpecForPath(path);

  if (!spec) {
    return false;
  }

  return (
    isEditorPaneAttached(moduleDocManager, spec, path) &&
    hasOpenRenderView(moduleDocManager, path)
  );
};

const closeAllRenderViews = async (
  docManager: IDocumentManager,
  path: string,
): Promise<void> => {
  const spec = getWorkspaceSpecForPath(path);

  if (!spec) {
    return;
  }

  await Promise.all(
    spec.renderViews.map(async (view) => {
      const widget = docManager.findWidget(
        documentPathForRenderView(path, view),
        view.factory,
      );

      if (widget && !widget.isDisposed) {
        await closeRenderWidget(widget);
      }
    }),
  );
};

/** Open the source editor to the left of an already-open render view. */
const openEditorBesideView = (
  docManager: IDocumentManager,
  path: string,
  spec: KuusiWorkspaceSpec,
  viewWidget: Widget | null,
): Widget | null => {
  const options: DocumentRegistry.IOpenOptions =
    viewWidget && !viewWidget.isDisposed
      ? { mode: "split-left", ref: viewWidget.id, activate: true }
      : { activate: true };

  return (
    docManager.openOrReveal(path, spec.editorFactory, undefined, options) ??
    null
  );
};

type OpenRenderViewOptions = {
  /** When false, keep the Jupyter editor focused so its menu/toolbar stay live. */
  activateRender?: boolean;
  /**
   * Open the view beside the editor (split) instead of as a plain tab next
   * to it. Defaults to the "Open views beside the editor" setting; pass
   * `true` to force a split regardless (the Launcher's explicit "Kuusi"
   * split-workspace entry always wants one).
   */
  split?: boolean;
};

const isDocumentWidget = (widget: Widget): widget is IDocumentWidget =>
  "toolbar" in widget && Boolean((widget as IDocumentWidget).toolbar);

/** Paths currently opening a split workspace (dedupe launcher + auto-open). */
const splittingPaths = new Set<string>();

const splitRightOf = (
  editor: Widget,
  activate: boolean,
): DocumentRegistry.IOpenOptions => ({
  mode: "split-right",
  ref: editor.id,
  activate,
});

/** Same slot as the editor, as a plain tab — no split. */
const tabAfterOf = (
  editor: Widget,
  activate: boolean,
): DocumentRegistry.IOpenOptions => ({
  mode: "tab-after",
  ref: editor.id,
  activate,
});

/** How long to wait for `close()` to actually finish tearing a widget down
 * before giving up and proceeding anyway — see the comment in
 * `closeRenderWidget` for why this wait exists at all. Generous, since the
 * failure mode of waiting too long is just a slower switch, not a bug. */
const CLOSE_RENDER_WIDGET_TIMEOUT_MS = 3000;

const closeRenderWidget = async (widget: Widget | null): Promise<void> => {
  if (!widget || widget.isDisposed) {
    return;
  }

  // `widget.close()` returning is not the same as the widget actually being
  // torn down — observed directly: for these document widgets, isAttached
  // stayed true right after an awaited close(). A plain `await widget.close()`
  // was trusting that false signal and moving on regardless. `disposed` is
  // the one signal Lumino guarantees fires exactly once teardown has
  // actually finished, so wait for that instead — bounded, in case it never
  // fires (e.g. an unexpected confirmation prompt), so a stuck widget delays
  // rather than hangs the whole switch.
  const disposal = new Promise<void>((resolve) => {
    widget.disposed.connect(() => resolve());
  });
  widget.close();
  await Promise.race([
    disposal,
    new Promise<void>((resolve) => {
      setTimeout(resolve, CLOSE_RENDER_WIDGET_TIMEOUT_MS);
    }),
  ]);
};

const closeOtherRenderViews = async (
  docManager: IDocumentManager,
  workspacePath: string,
  keepView: KuusiRenderViewSpec,
): Promise<void> => {
  const spec = getWorkspaceSpecForPath(workspacePath);

  if (!spec) {
    return;
  }

  const keepPath = documentPathForRenderView(workspacePath, keepView);

  await Promise.all(
    spec.renderViews.map(async (view) => {
      if (view.factory === keepView.factory) {
        return;
      }

      const widget = docManager.findWidget(
        documentPathForRenderView(workspacePath, view),
        view.factory,
      );

      if (!widget || widget.isDisposed) {
        return;
      }

      if (
        widget.context.path === keepPath &&
        view.factory === keepView.factory
      ) {
        return;
      }

      await closeRenderWidget(widget);
    }),
  );
};

const hasOpenRenderView = (
  docManager: IDocumentManager,
  path: string,
): boolean => {
  const spec = getWorkspaceSpecForPath(path);

  if (!spec) {
    return false;
  }

  return spec.renderViews.some((view) => {
    const widget = docManager.findWidget(
      documentPathForRenderView(path, view),
      view.factory,
    );
    return Boolean(widget && !widget.isDisposed && widget.isAttached);
  });
};

const shouldAutoSplitPath = (_path: string): boolean => {
  // Markdown / notebooks open the editor alone; Kuusi View is toolbar-driven.
  // TeX + Live PDF moved to academic-toolkit.
  return false;
};

export const ensureKuusiEditorPane = (
  docManager: IDocumentManager,
  path: string,
  kind: KuusiWorkspaceKind,
  activate = true,
): Widget | null => {
  const { editorFactory } = getWorkspaceSpec(kind);

  return (
    docManager.openOrReveal(path, editorFactory, undefined, {
      activate,
    }) ?? null
  );
};

export const openKuusiRenderView = async (
  app: JupyterFrontEnd,
  docManager: IDocumentManager,
  path: string,
  viewId: KuusiRenderViewId,
  editorWidget?: Widget | null,
  options?: OpenRenderViewOptions,
): Promise<IDocumentWidget | null> => {
  const kind = getWorkspaceKind(path);

  if (!kind) {
    return null;
  }

  const spec = getWorkspaceSpec(kind);
  const view = spec.renderViews.find((entry) => entry.id === viewId);

  if (!view) {
    return null;
  }

  const editor =
    editorWidget ??
    docManager.findWidget(path, spec.editorFactory) ??
    ensureKuusiEditorPane(docManager, path, kind, false);

  if (!editor) {
    return null;
  }

  // Single-document mode shows one document at a time (no splits, no tab bar):
  // a render view opened in the background is never seen, so show it, and let
  // the switcher's leading Editor segment come back.
  const singleDocument = isSingleDocumentMode(app);

  // Coming from the editor (single-document mode): the switcher's highlight
  // starts on its Editor button and slides to this view.
  if (singleDocument && !editor.isDisposed && editor.isVisible) {
    switcherOrigin.key = "editor";
  }
  const activateRender = singleDocument || options?.activateRender !== false;
  // Single-document mode has no splits anyway — the mode here doesn't matter.
  const split = singleDocument || (options?.split ?? getSplitViewOnOpen());
  // A view that is already showing this document gives the new one its slot (a
  // tab after it, then it closes). Splitting off the editor again made a third
  // pane for a moment: the new view laid itself out a sliver wide, then jumped.
  const previous = spec.renderViews
    .filter((entry) => entry.factory !== view.factory)
    .map((entry) =>
      docManager.findWidget(
        documentPathForRenderView(path, entry),
        entry.factory,
      ),
    )
    .find((widget) => widget && !widget.isDisposed && widget.isAttached);
  const openOptions = previous
    ? tabAfterOf(previous, activateRender)
    : split
      ? splitRightOf(editor, activateRender)
      : tabAfterOf(editor, activateRender);

  const documentPath = documentPathForRenderView(path, view);
  const existing = docManager.findWidget(documentPath, view.factory);
  const wasAttached = Boolean(existing?.isAttached);

  const renderWidget = docManager.openOrReveal(
    documentPath,
    view.factory,
    undefined,
    openOptions,
  ) as IDocumentWidget | null;

  if (renderWidget && !editor.isDisposed && wasAttached) {
    app.shell.add(renderWidget, "main", openOptions);
  }

  // Lumino places a new dock widget on a later message; run it now so the view
  // is never painted at its unplaced size.
  MessageLoop.flush();

  await closeOtherRenderViews(docManager, path, view);

  app.commands.notifyCommandChanged(SWITCH_KUUSI_RENDER_VIEW_COMMAND);

  if (renderWidget && !renderWidget.isDisposed) {
    // One chrome settle after dock — no 0/450/900 pin storm.
    ensureKuusiRenderToolbarChrome(app, renderWidget, view.factory);
  }

  if (singleDocument && renderWidget && !renderWidget.isDisposed) {
    app.shell.activateById(renderWidget.id);
  }

  if (isDocumentWidget(editor) && !editor.isDisposed) {
    scheduleDocumentToolbarRelayout(editor);
    if (!activateRender) {
      app.shell.activateById(editor.id);
    }
  }

  return renderWidget;
};

export const openKuusiSplitWorkspace = (
  app: JupyterFrontEnd,
  docManager: IDocumentManager,
  path: string,
  viewId?: KuusiRenderViewId,
): void => {
  const spec = getWorkspaceSpecForPath(path);

  if (!spec) {
    return;
  }

  if (splittingPaths.has(path)) {
    return;
  }

  splittingPaths.add(path);

  try {
    const editor = ensureKuusiEditorPane(docManager, path, spec.kind, true);

    if (!editor) {
      splittingPaths.delete(path);
      return;
    }

    const renderId =
      viewId && spec.renderViews.some((view) => view.id === viewId)
        ? viewId
        : spec.defaultRenderId;

    // This is the explicit "split workspace" entry point (Launcher tile /
    // command) — it always splits, regardless of the switcher's setting.
    void openKuusiRenderView(app, docManager, path, renderId, editor, {
      activateRender: false,
      split: true,
    }).finally(
      () => {
        splittingPaths.delete(path);
      },
    );
  } catch (error) {
    splittingPaths.delete(path);
    throw error;
  }
};

/**
 * Markdown and notebooks stay editor-only until the user clicks Kuusi View.
 * (TeX auto-split lived here before Live PDF / TeX moved to academic-toolkit.)
 */
export const bindKuusiSplitWorkspaceOnOpen = (
  app: JupyterFrontEnd,
  docManager: IDocumentManager,
  notebookTracker: INotebookTracker,
  editorTracker: IEditorTracker | null,
): void => {
  const maybeSplit = (path: string | null | undefined): void => {
    if (!path || !shouldAutoSplitPath(path)) {
      return;
    }

    if (splittingPaths.has(path) || hasOpenRenderView(docManager, path)) {
      return;
    }

    // Defer so the editor finishes attaching before split-right refs it.
    requestAnimationFrame(() => {
      if (splittingPaths.has(path) || hasOpenRenderView(docManager, path)) {
        return;
      }

      if (!shouldAutoSplitPath(path)) {
        return;
      }

      openKuusiSplitWorkspace(app, docManager, path);
    });
  };

  notebookTracker.widgetAdded.connect((_, panel) => {
    // Skip render-only notebook factories (Article pane).
    if (panel.hasClass("jp-KuusiNotebookArticle")) {
      return;
    }

    maybeSplit(panel.context.path);
  });

  editorTracker?.widgetAdded.connect((_, widget) => {
    maybeSplit(widget.context.path);
  });
};

export const registerKuusiSplitWorkspaceCommands = (
  app: JupyterFrontEnd,
  docManager: IDocumentManager,
): void => {
  moduleDocManager = docManager;
  splitState.isOpen = isKuusiSplitOpenForPath;

  app.commands.addCommand(OPEN_KUUSI_SPLIT_WORKSPACE_COMMAND, {
    label: "Kuusi",
    caption: "Open the source editor on the left and a render view on the right",
    execute: (args: WorkspaceCommandArgs) => {
      const path = args.path;

      if (!path || !getWorkspaceKind(path)) {
        return;
      }

      openKuusiSplitWorkspace(app, docManager, path);
    },
  });

  app.commands.addCommand(SHOW_KUUSI_EDITOR_COMMAND, {
    label: "Show editor",
    caption: "Go back to the source editor (single-document mode)",
    execute: (args: WorkspaceCommandArgs) => {
      const path = args.path;
      const kind = path ? getWorkspaceKind(path) : null;

      if (!path || !kind) {
        return;
      }

      const editor = ensureKuusiEditorPane(docManager, path, kind, true);

      if (editor) {
        app.shell.activateById(editor.id);
      }
    },
  });

  app.commands.addCommand(SWITCH_KUUSI_RENDER_VIEW_COMMAND, {
    label: "Switch render view",
    execute: (args: WorkspaceCommandArgs) => {
      const path = args.path;
      const viewId = args.viewId;

      if (!path || !viewId) {
        return;
      }

      return openKuusiRenderView(app, docManager, path, viewId);
    },
  });

  app.commands.addCommand(TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND, {
    label: "Toggle split editor and view",
    caption:
      "Show the source editor and a render view side by side, or close the second pane",
    isToggled: (args: WorkspaceCommandArgs) =>
      args.path ? isKuusiSplitOpenForPath(args.path) : false,
    execute: async (args: WorkspaceCommandArgs) => {
      const path = args.path;

      if (!path) {
        return;
      }

      const spec = getWorkspaceSpecForPath(path);

      if (!spec) {
        return;
      }

      const factory = args.factory;
      const fromEditor = factory ? factory === spec.editorFactory : false;
      const splitOpen =
        isEditorPaneAttached(docManager, spec, path) &&
        hasOpenRenderView(docManager, path);

      if (splitOpen) {
        // Close the pane the user is NOT looking at, keeping the focused one.
        if (fromEditor) {
          await closeAllRenderViews(docManager, path);
        } else {
          const editor = docManager.findWidget(path, spec.editorFactory);
          await closeRenderWidget(editor ?? null);
        }
      } else if (fromEditor) {
        const editor = docManager.findWidget(path, spec.editorFactory) ?? null;
        // Explicit "toggle split" — always splits, regardless of the
        // switcher's setting.
        await openKuusiRenderView(
          app,
          docManager,
          path,
          spec.defaultRenderId,
          editor,
          { activateRender: false, split: true },
        );
      } else {
        const viewWidget = factory
          ? docManager.findWidget(path, factory)
          : null;
        openEditorBesideView(docManager, path, spec, viewWidget ?? null);
      }

      app.commands.notifyCommandChanged(TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND);
    },
  });
};
