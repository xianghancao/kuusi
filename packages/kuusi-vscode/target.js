// The document that "Insert" in a chat writes into: the one used last, however
// it is open (text editor, notebook or a Kuusi view).
const vscode = require("vscode");
const { placeBlock, position, toLF } = require("./sync.js");

class InsertTarget {
  constructor() {
    /** A TextDocument or a NotebookDocument. */
    this.last = null;
    /** Where the cursor was in it: a line, or the cell after the chosen ones. */
    this.cursor = null;
    const note = (editor) => {
      const document = editor?.document ?? editor?.notebook;
      // Not output panels, settings and the like.
      if (!document || !["file", "untitled", "vscode-remote"].includes(document.uri.scheme)) return;
      this.last = document;
      this.cursor = editor.notebook ? editor.selections[0]?.end : editor.selection.active.line;
    };
    // The chat may cover the document: its editor is gone then.
    const follow = (editor) => {
      if ((editor.document ?? editor.notebook) === this.last) note(editor);
    };
    note(vscode.window.activeTextEditor);
    note(vscode.window.activeNotebookEditor);
    this.subscriptions = [
      vscode.window.onDidChangeActiveTextEditor(note),
      vscode.window.onDidChangeActiveNotebookEditor(note),
      vscode.window.onDidChangeTextEditorSelection(({ textEditor }) => follow(textEditor)),
      vscode.window.onDidChangeNotebookEditorSelection(({ notebookEditor }) => follow(notebookEditor)),
    ];
  }

  /** A Kuusi view became the active one. */
  use(document) {
    if (document !== this.last) this.cursor = null;
    this.last = document;
  }

  dispose() {
    this.subscriptions.forEach((s) => s.dispose());
  }

  /** The document used last, or a Markdown file in sight; null when there is none. */
  get document() {
    if (this.last && !this.last.isClosed) {
      // A cell's text is a document of its own; the notebook takes the block.
      return this.last.notebook ?? this.last;
    }
    return vscode.window.visibleTextEditors.find(({ document }) => document.languageId === "markdown")?.document ?? null;
  }

  async insert(block) {
    const { document } = this;
    if (!document) return false;
    const cursor = document === this.last ? this.cursor : null;
    const edit = new vscode.WorkspaceEdit();

    if (document.notebookType) {
      const editor = vscode.window.visibleNotebookEditors.find(({ notebook }) => notebook === document);
      const at = Math.min(editor?.selections[0]?.end ?? cursor ?? Infinity, document.cellCount);
      const cell = new vscode.NotebookCellData(vscode.NotebookCellKind.Markup, block, "markdown");
      edit.set(document.uri, [vscode.NotebookEdit.insertCells(at, [cell])]);
      if (!(await vscode.workspace.applyEdit(edit))) return false;
      this.cursor = at + 1;
      if (editor) {
        const added = new vscode.NotebookRange(at, at + 1);
        editor.selections = [added];
        editor.revealRange(added);
      }
      return true;
    }

    const editor = vscode.window.visibleTextEditors.find((e) => e.document === document);
    const source = toLF(document.getText());
    const { start, text } = placeBlock(source, editor?.selection.active.line ?? cursor ?? document.lineCount - 1, toLF(block));
    const from = position(source, start);
    edit.insert(document.uri, new vscode.Position(from.line, from.character), text);
    if (!(await vscode.workspace.applyEdit(edit))) return false;
    // Behind the block, so that the next one follows it.
    const end = position(source.slice(0, start) + text, start + text.trimEnd().length);
    this.cursor = end.line;
    if (editor) {
      const behind = new vscode.Position(end.line, end.character);
      editor.selection = new vscode.Selection(behind, behind);
      editor.revealRange(new vscode.Range(from.line, from.character, end.line, end.character),
        vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
    return true;
  }
}

module.exports = { InsertTarget };
