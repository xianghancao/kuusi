// Kuusi AI view layer — may import `@jupyterlab/*`.
//
// Inserts a block's raw Markdown into the user's active document. The chat widget
// itself becomes `app.shell.currentWidget` when focused, so we remember the most
// recently active Notebook / Markdown editor separately (ActiveDocTracker).

import type { JupyterFrontEnd } from "@jupyterlab/application";
import {
  NotebookActions,
  type INotebookTracker,
  type NotebookPanel,
} from "@jupyterlab/notebook";
import type { IEditorTracker } from "@jupyterlab/fileeditor";
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { FileEditor } from "@jupyterlab/fileeditor";

export type InsertTarget = "notebook" | "markdown";

/** Remembers the last Notebook / Markdown editor the user focused, ignoring the
 * chat widget and other panels. */
export class ActiveDocTracker {
  private _notebook: NotebookPanel | null = null;
  private _editor: IDocumentWidget<FileEditor> | null = null;
  private _lastKind: InsertTarget | null = null;

  constructor(
    app: JupyterFrontEnd,
    private readonly notebookTracker: INotebookTracker,
    private readonly editorTracker: IEditorTracker | null,
  ) {
    app.shell.currentChanged?.connect((_sender, args) => {
      const widget = (args?.newValue ?? app.shell.currentWidget) ?? null;
      if (!widget) {
        return;
      }
      if (notebookTracker.has(widget)) {
        this._notebook = widget as NotebookPanel;
        this._lastKind = "notebook";
      } else if (editorTracker?.has(widget)) {
        this._editor = widget as IDocumentWidget<FileEditor>;
        this._lastKind = "markdown";
      }
    });
  }

  private get notebook(): NotebookPanel | null {
    const w = this.notebookTracker.currentWidget ?? this._notebook;
    return w && !w.isDisposed ? w : null;
  }

  private get editor(): IDocumentWidget<FileEditor> | null {
    const w = this.editorTracker?.currentWidget ?? this._editor;
    return w && !w.isDisposed ? w : null;
  }

  /** Path of the document the user was last editing (notebook or Markdown),
   * for @-mention when dropping a cell / selection into the AI input. */
  activePath(): string | null {
    if (this._lastKind === "markdown") {
      const ed = this.editor;
      if (ed) {
        return ed.context.path;
      }
    }
    const nb = this.notebook;
    if (nb) {
      return nb.context.path;
    }
    const ed = this.editor;
    return ed ? ed.context.path : null;
  }

  /** Insert `raw` Markdown into the active document; returns the target, or null
   * when nothing suitable is open. */
  insert(raw: string): InsertTarget | null {
    const nb = this.notebook;
    const ed = this.editor;
    const order: InsertTarget[] =
      this._lastKind === "markdown" ? ["markdown", "notebook"] : ["notebook", "markdown"];

    for (const kind of order) {
      if (kind === "notebook" && nb) {
        this._insertNotebookCell(nb, raw);
        return "notebook";
      }
      if (kind === "markdown" && ed) {
        this._insertEditorText(ed, raw);
        return "markdown";
      }
    }
    return null;
  }

  private _insertNotebookCell(panel: NotebookPanel, raw: string): void {
    const notebook = panel.content;
    NotebookActions.insertBelow(notebook);
    NotebookActions.changeCellType(notebook, "markdown");
    notebook.activeCell?.model.sharedModel.setSource(raw);
  }

  private _insertEditorText(widget: IDocumentWidget<FileEditor>, raw: string): void {
    const editor = widget.content.editor;
    const offset = editor.getOffsetAt(editor.getCursorPosition());
    const source = editor.model.sharedModel.getSource();
    const insert = `${offset > 0 ? "\n\n" : ""}${raw}\n\n`;
    editor.model.sharedModel.setSource(
      source.slice(0, offset) + insert + source.slice(offset),
    );
    const pos = editor.getPositionAt(offset + insert.length);
    if (pos) {
      editor.setCursorPosition(pos);
    }
  }
}
