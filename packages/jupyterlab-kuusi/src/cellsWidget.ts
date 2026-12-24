import type { IEditorMimeTypeService } from "@jupyterlab/codeeditor";
import { MarkdownCell } from "@jupyterlab/cells";
import {
  ABCWidgetFactory,
  DocumentRegistry,
  DocumentWidget,
} from "@jupyterlab/docregistry";
import {
  Notebook,
  NotebookActions,
  type INotebookModel,
  type NotebookPanel,
} from "@jupyterlab/notebook";
import type { IRenderMimeRegistry } from "@jupyterlab/rendermime";
import type { Contents } from "@jupyterlab/services";
import type { Message } from "@lumino/messaging";
import { ToolbarButton, numberingIcon } from "@jupyterlab/ui-components";
import { Panel } from "@lumino/widgets";

import { cellsToMarkdown, markdownToCellSources } from "./cellsModel";
import {
  cellsNotebookToMarkdown,
  createCellsNotebookModel,
  loadMarkdownIntoCellsNotebook,
} from "./cellsNotebookSync";
import { createKuusiTranslator } from "./kuusiI18n";
import { attachCellsEditorFormatBar } from "./markdownEditorFormatBar";
import { cellsIcon } from "./kuusiIcon";
import { applyKuusiTabIcon } from "./kuusiTabIcon";
import {
  type DocumentContextResolver,
  wrapDocumentUrlResolver,
} from "./markdownResourceUrls";
import { updateSharedText } from "./textSplice";

type TextModel = DocumentRegistry.ICodeModel;

const NUMBERING_STORAGE_KEY = "kuusi:cells:numbering";

const loadNumbering = (): boolean => {
  try {
    return window.localStorage.getItem(NUMBERING_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

const PUSH_DELAY_MS = 120;
const PULL_DELAY_MS = 150;

/**
 * A Markdown file shown as a real Jupyter notebook: the file is split into
 * cells (the same split Mind Map uses), held in an in-memory notebook model
 * and displayed by JupyterLab's own `Notebook` widget — so cell chrome,
 * selection, command/edit modes and the CodeMirror editor are the notebook's
 * own, not look-alikes. The model and the file are kept in step in both
 * directions; there is no kernel, so "run" only renders.
 */
export class CellsPanel extends Panel {
  readonly notebook: Notebook;

  private readonly _model: INotebookModel;

  private _syncingFromText = false;

  private _textPullStale = false;

  private _pushTimer: number | null = null;

  private _pullTimer: number | null = null;

  private _pendingDelete = false;

  /** The Markdown this view last wrote to (or read from) the file. The file's
   * change signal for our own write must not trigger a reload: a reload built
   * from that text drops whatever was typed after it was written, and
   * replaces the cell's editor, so the next keystrokes go nowhere. */
  private _lastSynced: string | null = null;

  constructor(
    private readonly _context: DocumentRegistry.IContext<TextModel>,
    rendermime: IRenderMimeRegistry,
    contents: Contents.IManager,
    contentFactory: NotebookPanel.IContentFactory,
    mimeTypeService: IEditorMimeTypeService,
  ) {
    super();
    this.addClass("jp-KuusiCellsPanel");

    const resolver = wrapDocumentUrlResolver(
      _context.urlResolver as DocumentContextResolver,
      contents,
    );

    this._model = createCellsNotebookModel();
    this.notebook = contentFactory.createNotebook({
      rendermime: rendermime.clone({ resolver }),
      contentFactory,
      mimeTypeService,
      // "defer" renders cells in idle batches like the default "full" mode
      // does, but without its virtualization, which reads a cell's model in
      // an animation frame after the cell may already be gone.
      notebookConfig: {
        ...Notebook.defaultNotebookConfig,
        windowingMode: "defer",
      },
    });
    this.notebook.model = this._model;
    this.notebook.addClass("jp-NotebookPanel-notebook");
    this.addWidget(this.notebook);
    // The same floating Kuusi edit toolbar (Aa, Body, List, Math, …) a plain
    // notebook has, acting on the selected cell's editor.
    attachCellsEditorFormatBar(this);

    this.node.addEventListener("keydown", this._onKeyDown);
    this.node.addEventListener("dblclick", this._onDoubleClick);
    this.numbering = loadNumbering();
    this._bindSync();
  }

  /** Show "[n]" in each cell's prompt column (cells.css counts the cells). */
  get numbering(): boolean {
    return this.hasClass("is-numbered");
  }

  set numbering(on: boolean) {
    this.toggleClass("is-numbered", on);
    try {
      window.localStorage.setItem(NUMBERING_STORAGE_KEY, on ? "1" : "0");
    } catch {
      // Storage unavailable: the choice just lasts for this view.
    }
  }

  dispose(): void {
    if (this.isDisposed) {
      return;
    }

    this.node.removeEventListener("keydown", this._onKeyDown);
    this.node.removeEventListener("dblclick", this._onDoubleClick);
    this._clearTimers();
    super.dispose();

    if (!this._model.isDisposed) {
      this._model.dispose();
    }
  }

  /** Catch up with the file if it changed while this view was hidden. */
  pullTextIfStale(): void {
    if (this._textPullStale) {
      this._textPullStale = false;
      this._pullFromText();
    }
  }

  private _bindSync(): void {
    const textModel = this._context.model;

    this._model.contentChanged.connect(this._schedulePush, this);
    this._model.cells.changed.connect(this._schedulePush, this);
    textModel.sharedModel.changed.connect(this._onTextChanged, this);
    this._context.saveState.connect(this._onSaveState, this);

    void this._context.ready.then(() => {
      if (!this.isDisposed) {
        this._pullFromText();
        // A notebook opens with its first cell selected.
        if (this.notebook.widgets.length > 0) {
          this.notebook.activeCellIndex = 0;
        }
      }
    });
  }

  private _clearTimers(): void {
    if (this._pushTimer !== null) {
      window.clearTimeout(this._pushTimer);
      this._pushTimer = null;
    }
    if (this._pullTimer !== null) {
      window.clearTimeout(this._pullTimer);
      this._pullTimer = null;
    }
  }

  private _schedulePush(): void {
    // Loading text into the cells is not an edit. Writing it back would undo
    // what was typed in the source editor in the meantime.
    if (this._syncingFromText) {
      return;
    }
    if (this._pushTimer !== null) {
      window.clearTimeout(this._pushTimer);
    }
    this._pushTimer = window.setTimeout(() => {
      this._pushTimer = null;
      this._pushToText();
    }, PUSH_DELAY_MS);
  }

  private _pushToText(): void {
    // A view that missed edits made in the source editor would overwrite
    // them with its older state.
    if (
      this._syncingFromText ||
      this._textPullStale ||
      this._pullTimer !== null ||
      this.isDisposed
    ) {
      return;
    }

    const markdown = cellsNotebookToMarkdown(this._model);
    const source = this._context.model.sharedModel.getSource();

    // Nothing was edited: leave headings without a blank line as they are.
    if (cellsToMarkdown(markdownToCellSources(source)) === markdown) {
      return;
    }
    if (markdown !== source) {
      this._lastSynced = markdown;
      updateSharedText(this._context.model.sharedModel, markdown);
    }
  }

  private _onTextChanged(): void {
    if (this.isDisposed) {
      return;
    }
    // Echo of our own push (see `_lastSynced`).
    if (this._context.model.sharedModel.getSource() === this._lastSynced) {
      return;
    }
    if (!this.isVisible) {
      this._textPullStale = true;
      return;
    }
    if (this._pullTimer !== null) {
      window.clearTimeout(this._pullTimer);
    }
    this._pullTimer = window.setTimeout(() => {
      this._pullTimer = null;
      this._pullFromText();
    }, PULL_DELAY_MS);
  }

  private _pullFromText(): void {
    if (this.isDisposed) {
      return;
    }

    const markdown = this._context.model.sharedModel.getSource();

    // Echo of our own push: reloading would only reset selection and flicker.
    // Compared with what we wrote, not with the cells now — the cells may
    // already hold keystrokes typed since.
    if (
      markdown === this._lastSynced ||
      cellsNotebookToMarkdown(this._model) === markdown
    ) {
      return;
    }
    this._lastSynced = markdown;

    this._syncingFromText = true;
    try {
      loadMarkdownIntoCellsNotebook(markdown, this._model);
    } finally {
      this._syncingFromText = false;
    }
  }

  private _onSaveState(
    _sender: DocumentRegistry.IContext<TextModel>,
    state: DocumentRegistry.SaveState,
  ): void {
    if (state === "started") {
      this._pushToText();
    }
  }

  private _insertMarkdownCell(where: "above" | "below"): void {
    if (where === "above") {
      NotebookActions.insertAbove(this.notebook);
    } else {
      NotebookActions.insertBelow(this.notebook);
    }
    NotebookActions.changeCellType(this.notebook, "markdown");
  }

  /** Render the active cell (there is no kernel, so that is all "run" is). */
  private _runActiveCell(advance: boolean): void {
    const notebook = this.notebook;
    const cell = notebook.activeCell;

    if (cell instanceof MarkdownCell) {
      cell.rendered = true;
    }

    // Leave edit mode first: selecting a Markdown cell while in edit mode
    // un-renders it, so the cell we advance to would open as source.
    notebook.mode = "command";

    if (advance) {
      if (notebook.activeCellIndex === notebook.widgets.length - 1) {
        this._insertMarkdownCell("below");
      } else {
        notebook.activeCellIndex += 1;
      }
    }

    notebook.node.focus();
  }

  /** What "edit" means for a Markdown cell: show its source, then focus it. */
  private _enterEditMode(): void {
    const cell = this.notebook.activeCell;

    if (cell instanceof MarkdownCell) {
      cell.rendered = false;
    }
    this.notebook.mode = "edit";
  }

  // Stock JupyterLab only un-renders the cell on a double-click; putting the
  // caret in its editor is done by an application command that this view,
  // not being a tracked NotebookPanel, never gets.
  private readonly _onDoubleClick = (): void => {
    const cell = this.notebook.activeCell;

    if (cell instanceof MarkdownCell && !cell.rendered) {
      this.notebook.mode = "edit";
    }
  };

  // The notebook's own shortcuts are commands that only run for a
  // NotebookPanel tracked by the application, which this is not, so the
  // keys that define the notebook feel are handled here.
  private readonly _onKeyDown = (event: KeyboardEvent): void => {
    const notebook = this.notebook;

    if (event.key === "Enter" && (event.shiftKey || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      this._runActiveCell(event.shiftKey);
      return;
    }

    if (notebook.mode === "edit") {
      if (event.key === "Escape") {
        event.preventDefault();
        notebook.mode = "command";
        notebook.node.focus();
      }
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
      return;
    }

    const key = event.key;
    let handled = true;

    if (key === "Enter") {
      this._enterEditMode();
    } else if (key === "a") {
      this._insertMarkdownCell("above");
    } else if (key === "b") {
      this._insertMarkdownCell("below");
    } else if (key === "d") {
      // `dd` deletes, like the notebook: the first `d` only arms it.
      if (this._pendingDelete) {
        this._pendingDelete = false;
        NotebookActions.deleteCells(notebook);
      } else {
        this._pendingDelete = true;
        window.setTimeout(() => {
          this._pendingDelete = false;
        }, 600);
      }
    } else if (key === "ArrowUp" || key === "k") {
      NotebookActions.selectAbove(notebook);
    } else if (key === "ArrowDown" || key === "j") {
      NotebookActions.selectBelow(notebook);
    } else {
      handled = false;
    }

    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
}

export class CellsDocumentWidget extends DocumentWidget<CellsPanel, TextModel> {
  constructor(options: DocumentWidget.IOptions<CellsPanel, TextModel>) {
    super(options);
    this.addClass("jp-KuusiCellsDocument");
    // The notebook's own toolbar styling, so the strip above the cells is
    // the same one a notebook has.
    this.toolbar.addClass("jp-NotebookPanel-toolbar");
    applyKuusiTabIcon(this.title, cellsIcon, "Kuusi Cells");

  }

  /** The "Number cells" button, placed at `index` on the toolbar — right
   * beside the Outline icon (articleToc.ts calls this once it has put Outline
   * at the far left). A no-op if it is already there. */
  ensureNumberingButton(index: number): void {
    const name = "kuusi-cells-numbering";
    if (Array.from(this.toolbar.names()).includes(name)) {
      return;
    }

    const t = createKuusiTranslator();
    const numbering = new ToolbarButton({
      icon: numberingIcon,
      tooltip: t.cellsNumbering(),
      pressed: this.content.numbering,
      onClick: () => {
        this.content.numbering = !this.content.numbering;
        numbering.pressed = this.content.numbering;
      },
    });
    this.toolbar.insertItem(index, name, numbering);
  }

  protected onAfterShow(msg: Message): void {
    super.onAfterShow(msg);
    this.content.pullTextIfStale();
  }
}

export class MarkdownCellsWidgetFactory extends ABCWidgetFactory<
  CellsDocumentWidget,
  TextModel
> {
  constructor(
    options: DocumentRegistry.IWidgetFactoryOptions<CellsDocumentWidget>,
    private _rendermime: IRenderMimeRegistry,
    private _contents: Contents.IManager,
    private _contentFactory: NotebookPanel.IContentFactory,
    private _mimeTypeService: IEditorMimeTypeService,
  ) {
    super(options);
  }

  protected createNewWidget(
    context: DocumentRegistry.IContext<TextModel>,
  ): CellsDocumentWidget {
    const content = new CellsPanel(
      context,
      this._rendermime,
      this._contents,
      this._contentFactory,
      this._mimeTypeService,
    );
    return new CellsDocumentWidget({ content, context });
  }
}
