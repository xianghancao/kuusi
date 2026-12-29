import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildNotebookOutline } from "./notebook-outline.js";
import {
  cellsToMarkdownDocument,
  markdownCellIndexToLine,
  markdownCellStartLines,
  markdownDocumentToCells,
  markdownLineToCellIndex,
  splitMarkdownIntoCells,
} from "./markdown-cells.js";

describe("splitMarkdownIntoCells", () => {
  it("splits on headings preceded by a blank line", () => {
    const cells = splitMarkdownIntoCells(
      "# Root\n\nIntro paragraph.\n\n## Child\n\nMore text.\n",
    );

    assert.equal(cells.length, 2);
    assert.match(cells[0]!.source as string, /^# Root/);
    assert.match(cells[1]!.source as string, /^## Child/);
  });

  it("splits on headings without a blank line between them", () => {
    const sources = (text: string) =>
      splitMarkdownIntoCells(text).map((cell) => cell.source);

    assert.deepEqual(sources("# abc\n## Chapter\n### ddd\n"), [
      "# abc",
      "## Chapter",
      "### ddd\n",
    ]);
    assert.deepEqual(sources("# A\ntext\n## B\nmore"), ["# A\ntext", "## B\nmore"]);
  });

  it("reads underlined headings", () => {
    const text = "Title\n=====\n\ntext\n\nPart\n---\nmore\n";
    const cells = splitMarkdownIntoCells(text);

    assert.deepEqual(cells.map((cell) => cell.source), [
      "Title\n=====\n\ntext\n",
      "Part\n---\nmore\n",
    ]);
    const root = buildNotebookOutline(cells);
    assert.equal(root.children[0]?.title, "Title");
    assert.equal(root.children[0]?.children[0]?.title, "Part");
    // A rule below longer text, or after a blank line, is a rule.
    assert.equal(splitMarkdownIntoCells("one\ntwo\n---\nthree\n").length, 1);
    assert.equal(splitMarkdownIntoCells("one\n\n---\n\ntwo\n").length, 1);
  });

  it("leaves formulas and HTML whole", () => {
    for (const text of [
      "text\n$$\na\n# b\n$$\n",
      "$$\na\n\n# b\n\nc\n$$\n",
      "<div>\n# x\n</div>\n",
      "- item\n\n  ```py\n  # c\n  ```\n",
      "> # quoted\n",
    ]) {
      assert.equal(splitMarkdownIntoCells(text).length, 1, text);
    }
    // A stray $$ does not swallow the rest.
    assert.equal(splitMarkdownIntoCells("costs $$\n\n# A\n\n# B\n").length, 3);
  });

  it("loses no line of any document", () => {
    const parts = ["# A", "text", "", "  - x", "```", "$$", "---", "===", "<div>", "</div>", "::: note", ":::", "> q", "\t# t", "| a | b |", "|---|---|", "[x]: http://y", "🌲 中"];
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;

    for (let i = 0; i < 3000; i += 1) {
      const text = Array.from({ length: random(12) }, () => parts[random(parts.length)]).join("\n");
      const kept = splitMarkdownIntoCells(text).map((cell) => cell.source).join("\n");
      const words = (value: string) => value.split("\n").filter((line) => line.trim());
      assert.deepEqual(words(kept), words(text), JSON.stringify(text));
    }
  });

  it("keeps the spaces at the end of a line", () => {
    const source = "text  \n## B\n";
    assert.equal(
      cellsToMarkdownDocument(splitMarkdownIntoCells(source)),
      "text  \n\n## B\n",
    );
  });

  it("does not take every # line for a heading", () => {
    const whole = (text: string) =>
      assert.equal(splitMarkdownIntoCells(text).length, 1, text);

    whole("---\ntitle: x\n# a comment\n---\ntext\n");
    whole("text\n<!--\n# hidden\n-->\nmore\n");
    whole("- item\n    # not one\n");
    whole("text\n#hashtag\n");
    whole("::: columns\n::: column\n### Left\n:::\n::: column\n### Right\n:::\n:::\n");
    // After the block, headings split again.
    assert.equal(splitMarkdownIntoCells("::: block A\nx\n:::\n# B\n").length, 2);
  });

  it("does not split headings inside fenced code", () => {
    const cells = splitMarkdownIntoCells(
      "# Root\n\n```python\n# not a heading cell\nx = 1\n```\n\n## After code\n",
    );

    assert.equal(cells.length, 2);
    assert.match(cells[0]!.source as string, /# not a heading cell/);
  });

  it("round-trips through cellsToMarkdownDocument", () => {
    const source = "# A\n\nbody a\n\n## B\n\nbody b\n";
    const round = cellsToMarkdownDocument(splitMarkdownIntoCells(source));

    assert.equal(round, source);
  });
});

describe("markdownDocumentToCells", () => {
  it("seeds a root when the document is empty", () => {
    const cells = markdownDocumentToCells("\n");

    assert.equal(cells.length, 1);
    assert.match(cells[0]!.source as string, /^# Title/);
  });

  it("does not write the synthetic root back into the file", () => {
    const source = "---\ntitle: Deck\n---\n\n# Real\n\nBody.\n";
    const cells = markdownDocumentToCells(source);

    assert.match(cells[0]!.source as string, /^# Title/);
    assert.equal(cellsToMarkdownDocument(cells), source);
  });

  it("keeps the root once the user renames it", () => {
    const cells = markdownDocumentToCells("Intro.\n");
    cells[0] = { ...cells[0]!, source: "# Renamed\n" };

    assert.equal(cellsToMarkdownDocument(cells), "# Renamed\n\nIntro.\n");
  });

  it("builds the same outline shape as notebook cells", () => {
    const cells = markdownDocumentToCells(
      "# Root\n\n## Branch\n\nParagraph.\n",
    );
    const root = buildNotebookOutline(cells);

    assert.equal(root.children.length, 1);
    assert.equal(root.children[0]?.children.length, 1);
  });
});

describe("markdownLineToCellIndex", () => {
  it("maps lines to the cell that owns that source range", () => {
    const source = "# Root\n\nIntro.\n\n## Child\n\nBody.\n";
    const cells = markdownDocumentToCells(source);

    assert.ok(cells.length >= 2);
    assert.equal(markdownLineToCellIndex(source, 0), 0);
    assert.equal(markdownLineToCellIndex(source, 4), 1);
  });
});

describe("markdownCellStartLines", () => {
  it("returns the first source line of every cell", () => {
    const source = "# Root\n\nIntro.\n\n## Child\n\nBody.\n";

    assert.deepEqual(markdownCellStartLines(source), [0, 4]);
    assert.equal(markdownCellIndexToLine(source, 1), 4);
  });

  it("maps a synthetic root cell to line 0", () => {
    const source = "Intro.\n\n## Child\n";

    assert.deepEqual(markdownCellStartLines(source), [0, 0, 2]);
    assert.equal(markdownCellIndexToLine(source, 2), 2);
  });
});
