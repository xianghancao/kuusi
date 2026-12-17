import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cardIndexForHeadings,
  headingForCard,
  markdownHeadings,
} from "./outlineHeadings";

describe("markdownHeadings", () => {
  it("lists ATX headings with level and 0-based line", () => {
    assert.deepEqual(markdownHeadings("# A\n\ntext\n\n## B ##\n"), [
      { title: "A", level: 1, line: 0 },
      { title: "B", level: 2, line: 4 },
    ]);
  });

  it("skips fenced code, whatever fence it uses", () => {
    const source = "# A\n```\n# not\n```\n~~~~\n## nor\n~~~~\n## B\n";

    assert.deepEqual(
      markdownHeadings(source).map((h) => h.title),
      ["A", "B"],
    );
  });

  it("does not close a fence with a shorter or different one", () => {
    assert.deepEqual(markdownHeadings("````\n```\n# in\n````\n# out\n").map((h) => h.title), [
      "out",
    ]);
  });

  it("skips YAML front matter but keeps real line numbers", () => {
    const heads = markdownHeadings("---\ntitle: x\n# not a heading\n---\n# Real\n");

    assert.deepEqual(heads, [{ title: "Real", level: 1, line: 4 }]);
  });

  it("needs a space after the hashes and drops empty headings", () => {
    assert.deepEqual(markdownHeadings("#tag\n#\n## \n# ok\n").map((h) => h.title), ["ok"]);
  });

  it("handles CRLF", () => {
    assert.deepEqual(markdownHeadings("# A\r\n\r\n## B\r\n").map((h) => h.line), [0, 2]);
  });
});

describe("cardIndexForHeadings", () => {
  // cards start at H2: 0:H1 1:H2(card0) 2:H3 3:H2(card1) 4:H1 5:H2(card2)
  const levels = [1, 2, 3, 2, 1, 2].map((level) => ({ level }));

  it("puts a deeper heading in the card it follows", () => {
    assert.deepEqual(cardIndexForHeadings(levels, 2), [0, 0, 0, 1, 2, 2]);
  });

  it("sends a shallower heading to the next card, or the first before any", () => {
    const got = cardIndexForHeadings(levels, 2);

    assert.equal(got[0], 0);
    assert.equal(got[4], 2);
  });

  it("is null when the document has no card", () => {
    assert.deepEqual(cardIndexForHeadings([{ level: 1 }, { level: 3 }], 2), [null, null]);
  });
});

describe("headingForCard", () => {
  const levels = [1, 2, 3, 2, 1, 2].map((level) => ({ level }));

  it("finds each card's front heading", () => {
    assert.equal(headingForCard(levels, 2, 0), 1);
    assert.equal(headingForCard(levels, 2, 1), 3);
    assert.equal(headingForCard(levels, 2, 2), 5);
    assert.equal(headingForCard(levels, 2, 3), null);
  });
});
