import {
  ABCWidgetFactory,
  DocumentRegistry,
  DocumentWidget,
} from "@jupyterlab/docregistry";
import type { IEditorMimeTypeService } from "@jupyterlab/codeeditor";
import type { NotebookPanel } from "@jupyterlab/notebook";
import type { IObservableList } from "@jupyterlab/observables";
import { IRenderMimeRegistry } from "@jupyterlab/rendermime";
import type { Contents } from "@jupyterlab/services";
import type { ITranslator } from "@jupyterlab/translation";
import { CommandRegistry } from "@lumino/commands";
import type { Message } from "@lumino/messaging";

import { MIND_MAP_ROOT_MARKDOWN } from "kuusi-kernel";

import { createMarkdownMindMapNotebookContext } from "./markdownMindMapContext";
import {
  createMarkdownMindMapNotebookModel,
  notebookModelIsSplitAs,
  notebookModelMatchesMarkdown,
  notebookModelToMarkdown,
  readTextModelSource,
  syncNotebookModelToTextContext,
  syncTextContextToNotebookModel,
} from "./markdownMindMapModel";
import { refitAfterDockResize } from "./dockResizeRefit";
import { mindMapIcon } from "./kuusiIcon";
import { ensureNotebookAutoReloadOnPluginToolbar } from "./notebookAutoReloadPlacement";
import { NotebookMindMapWidget } from "./notebookMindMapWidget";
import type { MindMapSourceKind } from "./notebookMindMapTypes";
import type { MindMapSettingsManager } from "./mindMapSettings";
import { applyKuusiTabIcon } from "./kuusiTabIcon";

type TextModel = DocumentRegistry.ICodeModel;

export class MarkdownMindMapDocumentWidget extends DocumentWidget<
  NotebookMindMapWidget,
  TextModel
> {
  private _textPullStale = false;

  private _pullTextFromSource: (() => void) | null = null;

  constructor(
    options: DocumentWidget.IOptions<NotebookMindMapWidget, TextModel>,
  ) {
    super(options);
    this.addClass("jp-KuusiNotebookMindMapDocument");
    this.addClass("jp-KuusiMarkdownMindMapDocument");
    this.toolbar.addClass("jp-NotebookPanel-toolbar");

    applyKuusiTabIcon(this.title, mindMapIcon, "Kuusi Markdown Mind Map");
    options.content.bindDocumentWidget(this);
    refitAfterDockResize(this, options.content);

    this._bindModelSync();

    const syncAutoReloadPlacement = (): void => {
      ensureNotebookAutoReloadOnPluginToolbar(this);
    };

    const placementObserver = new MutationObserver(syncAutoReloadPlacement);
    placementObserver.observe(this.content.node, {
      childList: true,
      subtree: true,
    });
    this.disposed.connect(() => {
      placementObserver.disconnect();
    });
    requestAnimationFrame(() => {
      syncAutoReloadPlacement();
      window.setTimeout(syncAutoReloadPlacement, 0);
    });
  }

  protected onAfterShow(msg: Message): void {
    super.onAfterShow(msg);

    if (this._textPullStale && !this.isDisposed) {
      this._textPullStale = false;
      this._pullTextFromSource?.();
    }
  }

  private _bindModelSync(): void {
    const notebookModel = this.content.notebook.model;

    if (!notebookModel) {
      return;
    }

    let syncingFromText = false;
    let syncTimer: number | null = null;
    let textPullTimer: number | null = null;
    /**
     * The text the map was last in step with. Compared with the text now, not
     * with the cells: those may already hold keystrokes typed since.
     */
    let lastSynced: string | null = null;

    const pushNotebookToText = (): void => {
      // A stale map predates edits made in the source editor; writing it back
      // would overwrite those edits.
      if (
        syncingFromText ||
        this._textPullStale ||
        this.isDisposed ||
        !notebookModel ||
        // Same for text that arrived a moment ago and is still to be read.
        textPullTimer !== null
      ) {
        return;
      }

      const before = lastSynced;
      // Set first: the write below reports back to onSharedModelChanged.
      lastSynced = notebookModelToMarkdown(notebookModel);
      if (!syncNotebookModelToTextContext(notebookModel, this.context)) {
        lastSynced = before;
      }
    };

    const schedulePush = (): void => {
      // Loading text into the map is not an edit. Writing it back would undo
      // what was typed in the source editor in the meantime.
      if (syncingFromText) {
        return;
      }

      if (syncTimer !== null) {
        window.clearTimeout(syncTimer);
      }

      syncTimer = window.setTimeout(() => {
        syncTimer = null;
        pushNotebookToText();
      }, 120);
    };

    notebookModel.contentChanged.connect(schedulePush);
    notebookModel.cells.changed.connect(schedulePush);

    /** Headings typed into one node become nodes when it is left. */
    const splitTypedHeadings = (): void => {
      if (this.isDisposed || notebook.mode === "edit") {
        return;
      }

      pushNotebookToText();

      if (
        textPullTimer !== null ||
        this._textPullStale ||
        notebookModelIsSplitAs(
          notebookModel,
          readTextModelSource(this.context.model),
        )
      ) {
        return;
      }

      const hadFocus = notebook.node.contains(document.activeElement);
      const index = notebook.activeCellIndex;
      syncingFromText = true;

      try {
        syncTextContextToNotebookModel(this.context, notebookModel);
        this.content.applyTextDocumentSnapshot();
      } finally {
        syncingFromText = false;
      }

      notebook.activeCellIndex = Math.min(index, notebookModel.cells.length - 1);
      if (hadFocus) {
        notebook.activate();
      }
    };
    const { notebook } = this.content;
    const onNotebookState = (
      _sender: unknown,
      args: { name: string; newValue: unknown },
    ): void => {
      if (args.name === "mode" && args.newValue === "command") {
        // After the notebook has finished leaving edit mode.
        window.setTimeout(splitTypedHeadings, 0);
      }
    };
    notebook.stateChanged.connect(onNotebookState);

    void this.context.ready.then(() => {
      if (this.isDisposed || !notebookModel) {
        return;
      }

      syncingFromText = true;
      lastSynced = readTextModelSource(this.context.model);

      try {
        syncTextContextToNotebookModel(this.context, notebookModel);
        this.content.applyTextDocumentSnapshot();
      } finally {
        syncingFromText = false;
      }
    });

    const pullTextIntoMindMap = (): void => {
      if (this.isDisposed || !notebookModel) {
        return;
      }

      const source = readTextModelSource(this.context.model);

      // Echo of our own push (or a no-op change): reloading would only reset
      // selection and flicker the map, and drop what was typed since.
      if (source === lastSynced) {
        return;
      }
      lastSynced = source;

      if (notebookModelMatchesMarkdown(notebookModel, source)) {
        return;
      }

      syncingFromText = true;

      try {
        syncTextContextToNotebookModel(this.context, notebookModel);
        this.content.applyTextDocumentSnapshot();
      } finally {
        syncingFromText = false;
      }
    };

    this._pullTextFromSource = pullTextIntoMindMap;

    const schedulePullFromText = (): void => {
      if (!this.isVisible) {
        this._textPullStale = true;
        return;
      }

      if (textPullTimer !== null) {
        window.clearTimeout(textPullTimer);
      }

      textPullTimer = window.setTimeout(() => {
        textPullTimer = null;
        pullTextIntoMindMap();
      }, 150);
    };

    const onSharedModelChanged = (): void => {
      if (this.isDisposed || !notebookModel) {
        return;
      }

      if (readTextModelSource(this.context.model) === lastSynced) {
        return;
      }

      schedulePullFromText();
    };

    const onSaveState = (
      _sender: DocumentRegistry.IContext<TextModel>,
      args: DocumentRegistry.SaveState,
    ): void => {
      if (args === "started") {
        pushNotebookToText();
      }
    };

    const onFileChanged = (): void => {
      if (this.isDisposed || this.context.model.dirty || !notebookModel) {
        return;
      }

      if (!this.isVisible) {
        this._textPullStale = true;
        return;
      }

      pullTextIntoMindMap();
    };

    // Keep the map in sync while editing in the Markdown source editor (dirty OK).
    this.context.model.sharedModel.changed.connect(onSharedModelChanged);
    this.context.saveState.connect(onSaveState);
    this.context.fileChanged.connect(onFileChanged);

    this.disposed.connect(() => {
      if (textPullTimer !== null) {
        window.clearTimeout(textPullTimer);
        textPullTimer = null;
      }

      if (syncTimer !== null) {
        window.clearTimeout(syncTimer);
        syncTimer = null;
      }

      notebookModel.contentChanged.disconnect(schedulePush);
      notebookModel.cells.changed.disconnect(schedulePush);
      this.context.model.sharedModel.changed.disconnect(onSharedModelChanged);
      this.context.saveState.disconnect(onSaveState);
      this.context.fileChanged.disconnect(onFileChanged);

      if (!notebookModel.isDisposed) {
        notebookModel.dispose();
      }
    });
  }
}

export class MarkdownMindMapWidgetFactory extends ABCWidgetFactory<
  MarkdownMindMapDocumentWidget,
  TextModel
> {
  static readonly NAME = "Kuusi Markdown Mind Map";

  constructor(
    private _rendermime: IRenderMimeRegistry,
    private _contentFactory: NotebookPanel.IContentFactory,
    private _mimeTypeService: IEditorMimeTypeService,
    private _commands: CommandRegistry,
    private _settingsManager: MindMapSettingsManager,
    private _kuusiTranslator: ITranslator,
    private _contents: Contents.IManager,
    toolbarFactory?: (
      widget: MarkdownMindMapDocumentWidget,
    ) =>
      | DocumentRegistry.IToolbarItem[]
      | IObservableList<DocumentRegistry.IToolbarItem>,
  ) {
    super({
      name: MarkdownMindMapWidgetFactory.NAME,
      modelName: "text",
      fileTypes: ["markdown"],
      toolbarFactory,
      preferKernel: false,
      canStartKernel: false,
    });
  }

  protected createNewWidget(
    context: DocumentRegistry.IContext<TextModel>,
  ): MarkdownMindMapDocumentWidget {
    const notebookModel = createMarkdownMindMapNotebookModel();
    const notebookContext = createMarkdownMindMapNotebookContext(
      context,
      notebookModel,
    );

    const content = new NotebookMindMapWidget(
      notebookContext,
      this._rendermime,
      this._contentFactory,
      this._mimeTypeService,
      this._commands,
      this._settingsManager,
      this._kuusiTranslator,
      this._contents,
      "markdown" satisfies MindMapSourceKind,
    );

    return new MarkdownMindMapDocumentWidget({ content, context });
  }
}

/** Initial content for Launcher-created markdown mind maps. */
export const buildNewMarkdownMindMapContent = (): string => MIND_MAP_ROOT_MARKDOWN;
