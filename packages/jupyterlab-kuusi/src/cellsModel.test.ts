import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cellsToMarkdown, markdownToCellSources } from "./cellsModel";

describe("markdownToCellSources", () => {
  it("splits at a heading preceded by a blank line", () => {
    const sources = markdownToCellSources("# A\n\ntext\n\n## B\n\nmore\n");

    assert.equal(sources.length, 2);
    assert.match(sources[0]!, /^# A/);
    assert.match(sources[1]!, /^## B/);
  });

  it("keeps body text ahead of the first heading as its own cell", () => {
    const sources = markdownToCellSources("intro\n\n# A\n");

    assert.equal(sources.length, 2);
    assert.match(sources[0]!, /^intro/);
  });

  it("splits at a heading without a blank line, and settles after one write", () => {
    const sources = markdownToCellSources("# A\n## B\ntext");
    assert.deepEqual(sources, ["# A", "## B\ntext"]);

    const written = cellsToMarkdown(sources);
    assert.equal(written, "# A\n\n## B\ntext");
    assert.equal(cellsToMarkdown(markdownToCellSources(written)), written);
  });

  it("does not split at a heading inside a fenced code block", () => {
    assert.equal(markdownToCellSources("```\n\n# not a heading\n```\n").length, 1);
  });
});

describe("cellsToMarkdown", () => {
  const roundTrips = (source: string): void => {
    assert.equal(cellsToMarkdown(markdownToCellSources(source)), source);
  };

  it("reconstructs a document with body text ahead of the first heading", () => {
    roundTrips("Just some text.\n\n# Title\n\nBody.\n");
  });

  it("reconstructs a document with no trailing newline", () => {
    roundTrips("# A\n\n## B\n\nb text\n\n## C\n\n### D");
  });

  it("reconstructs a document with no heading at all", () => {
    roundTrips("Just plain text, no headings anywhere.\n");
  });

  it("reconstructs an empty document", () => {
    roundTrips("");
  });

  it("keeps a blank line between a hand-made cell and the next one", () => {
    const text = cellsToMarkdown(["# A", "## B"]);

    assert.equal(text, "# A\n\n## B");
    assert.equal(markdownToCellSources(text).length, 2);
  });

  it("leaves the last cell exactly as it is", () => {
    assert.equal(cellsToMarkdown(["# A\n\n", "tail"]), "# A\n\n\ntail");
    assert.equal(cellsToMarkdown(["only"]), "only");
  });
});
