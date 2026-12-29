import "./testDom";

import assert from "node:assert/strict";
import { it } from "node:test";

import type { CodeEditor } from "@jupyterlab/codeeditor";

import { MarkdownFormat } from "./markdownFormat";

/** An editor over plain text; `|` marks the caret (`[`…`]` a selection). */
const run = (
  marked: string,
  action: (editor: CodeEditor.IEditor) => void,
): string => {
  let source = marked.replace(/[|[\]]/g, "");
  const from = marked.search(/[|[]/);
  const to = marked.includes("]") ? marked.indexOf("]") - 1 : from;
  const positionAt = (offset: number): CodeEditor.IPosition => {
    const lines = source.slice(0, offset).split("\n");
    return { line: lines.length - 1, column: lines[lines.length - 1].length };
  };
  const offsetAt = ({ line, column }: CodeEditor.IPosition): number =>
    source.split("\n").slice(0, line).join("\n").length + (line ? 1 : 0) + column;
  let selection = { start: positionAt(from), end: positionAt(to) };

  action({
    focus: () => undefined,
    getSelection: () => selection,
    setSelection: (next: typeof selection) => {
      selection = next;
    },
    getPositionAt: positionAt,
    getOffsetAt: offsetAt,
    model: {
      sharedModel: {
        getSource: () => source,
        updateSource: (start: number, end: number, text: string) => {
          source = source.slice(0, start) + text + source.slice(end);
        },
      },
    },
  } as unknown as CodeEditor.IEditor);

  const [a, b] = [offsetAt(selection.start), offsetAt(selection.end)];
  return a === b
    ? `${source.slice(0, a)}|${source.slice(a)}`
    : `${source.slice(0, a)}[${source.slice(a, b)}]${source.slice(b)}`;
};

it("keeps the caret where the user types on", () => {
  assert.equal(run("# A\n\n|", MarkdownFormat.blockQuote), "# A\n\n> |");
  assert.equal(run("# A\n\nso|me", MarkdownFormat.blockQuote), "# A\n\n> so|me");
  assert.equal(run("# A\n\n> so|me", MarkdownFormat.blockQuote), "# A\n\nso|me");
  assert.equal(run("a\n|", MarkdownFormat.bulletedList), "a\n- |");
  assert.equal(run("a\nite|m", MarkdownFormat.numberedList), "a\n1. ite|m");
  assert.equal(run("a\ntit|le", MarkdownFormat.heading2), "a\n## tit|le");
  assert.equal(run("Par|t\n---\nx", MarkdownFormat.heading3), "### Par|t\nx");
  assert.equal(run("Par|t\n---\nx", MarkdownFormat.heading2), "Par|t\nx");
  assert.equal(run("x\n[one\ntwo]\ny", MarkdownFormat.bulletedList), "x\n- [one\n- two]\ny");
});

it("puts the caret into what it inserted", () => {
  assert.match(run("a\n|", (editor) => MarkdownFormat.table(editor, 2, 2)), /^a\n\n?\| \|/);
  assert.match(run("a |", MarkdownFormat.linkMarkdown), /^a \[link\]\(\[https:/);
});
