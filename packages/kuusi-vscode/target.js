// The document that "Insert" in a chat writes into: the one used last, however
// it is open (text editor, notebook or a Kuusi view).
const vscode = require("vscode");
const { placeBlock, position, toLF } = require("./sync.js");

class InsertTarget {
  constructor() {
    /** A TextDocument or a NotebookDocument. */
    this.last = null;
    const note = (editor) => {
      const document = editor?.document ?? editor?.notebook;
      // Not output panels, settings and the like.
      if (document && ["file", "untitled", "vscode-remote"].includes(document.uri.scheme)) this.last = document;
    };
    note(vscode.window.activeTextEditor);
    note(vscode.window.activeNotebookEditor);
    this.subscriptions = [
      vscode.window.onDidChangeActiveTextEditor(note),
      vscode.window.onDidChangeActiveNotebookEditor(note),
    ];
  }

  /** A Kuusi view became the active one. */
  use(document) {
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
    const edit = new vscode.WorkspaceEdit();

    if (document.notebookType) {
      const editor = vscode.window.visibleNotebookEditors.find(({ notebook }) => notebook === document);
      const at = editor?.selections[0]?.end ?? document.cellCount;
      const cell = new vscode.NotebookCellData(vscode.NotebookCellKind.Markup, block, "markdown");
      edit.set(document.uri, [vscode.NotebookEdit.insertCells(at, [cell])]);
      if (!(await vscode.workspace.applyEdit(edit))) return false;
      if (editor) {
        const added = new vscode.NotebookRange(at, at + 1);
        editor.selections = [added];
        editor.revealRange(added);
      }
      return true;
    }

    const editor = vscode.window.visibleTextEditors.find((e) => e.document === document);
    const source = toLF(document.getText());
    const { start, text } = placeBlock(source, editor?.selection.active.line ?? document.lineCount - 1, toLF(block));
    const from = position(source, start);
    edit.insert(document.uri, new vscode.Position(from.line, from.character), text);
    if (!(await vscode.workspace.applyEdit(edit))) return false;
    if (editor) {
      // Behind the block, so that the next one follows it.
      const end = position(source.slice(0, start) + text, start + text.trimEnd().length);
      const cursor = new vscode.Position(end.line, end.character);
      editor.selection = new vscode.Selection(cursor, cursor);
      editor.revealRange(new vscode.Range(from.line, from.character, end.line, end.character),
        vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
    return true;
  }
}

module.exports = { InsertTarget };
