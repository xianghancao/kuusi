import "./testDom";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  romanNumeral,
  headingNumberLabels,
  tocEntries,
  contentHeadings,
  promoteFrontmatterTitle,
  FM_TITLE_ATTR,
} from "./articleStructure";

/** A rendered flow like jupyterlab-myst's: a frontmatter block (hidden by
 *  Kuusi) whose title is the only copy of the document's H1, then the body. */
const mystRendered = (): HTMLElement => {
  const rendered = document.createElement("div");
  rendered.innerHTML =
    '<div class="myst-fm-block"><h1 class="myst-fm-block-title">Title</h1></div>' +
    "<h2>Section</h2><h3>Sub</h3>";
  return rendered;
};

test("romanNumeral writes chapter numbers", () => {
  assert.equal(romanNumeral(1), "I");
  assert.equal(romanNumeral(4), "IV");
  assert.equal(romanNumeral(9), "IX");
  assert.equal(romanNumeral(14), "XIV");
  assert.equal(romanNumeral(49), "XLIX");
  assert.equal(romanNumeral(2024), "MMXXIV");
});

test("decimal numbering resets deeper levels", () => {
  assert.deepEqual(
    headingNumberLabels([1, 2, 2, 3, 1, 2], "decimal"),
    ["1", "1.1", "1.2", "1.2.1", "2", "2.1"],
  );
});

test("numbering is relative to the shallowest heading", () => {
  assert.deepEqual(headingNumberLabels([2, 3, 2], "decimal"), ["1", "1.1", "2"]);
});

test("skipped levels do not produce zero segments", () => {
  assert.deepEqual(headingNumberLabels([1, 3, 3], "decimal"), ["1", "1.1", "1.2"]);
});

test("roman numbering labels chapters", () => {
  assert.deepEqual(headingNumberLabels([1, 2, 1], "roman"), [
    "I",
    "1.1",
    "II",
  ]);
});

test("number depth limits which levels carry a number", () => {
  assert.deepEqual(headingNumberLabels([1, 2, 3, 1], "decimal", "h1"), ["1", "", "", "2"]);
  assert.deepEqual(headingNumberLabels([1, 2, 3], "decimal", "h2"), ["1", "1.1", ""]);
});

test("start at H2 leaves the title unnumbered", () => {
  assert.deepEqual(
    headingNumberLabels([1, 2, 3, 2], "decimal", "all", "h2"),
    ["", "1", "1.1", "2"],
  );
  assert.deepEqual(
    headingNumberLabels([1, 2, 2], "roman", "all", "h2"),
    ["", "I", "II"],
  );
  assert.deepEqual(
    headingNumberLabels([1, 2, 3, 4], "decimal", "h2", "h2"),
    ["", "1", "1.1", ""],
  );
});

test("tocEntries can leave Heading 1 out and counts depth from H2", () => {
  const list = [
    { level: 1, title: "Doc", number: "" },
    { level: 2, title: "A", number: "1" },
    { level: 3, title: "A.1", number: "1.1" },
    { level: 4, title: "deep", number: "" },
  ];
  assert.deepEqual(tocEntries(list, 2, 2).map((e) => e.title), ["A", "A.1"]);
  assert.deepEqual(tocEntries(list, 2).map((e) => e.title), ["Doc", "A"]);
});

test("none yields empty labels", () => {
  assert.deepEqual(headingNumberLabels([1, 2], "none"), ["", ""]);
});

test("tocEntries honours depth and drops empty titles", () => {
  const entries = tocEntries(
    [
      { level: 1, title: "A", number: "1" },
      { level: 2, title: "B", number: "1.1" },
      { level: 3, title: "C", number: "1.1.1" },
      { level: 2, title: "", number: "1.2" },
    ],
    2,
  );
  assert.deepEqual(entries.map((e) => e.title), ["A", "B"]);
});

test("contentHeadings skips the frontmatter block", () => {
  const rendered = mystRendered();
  assert.deepEqual(
    contentHeadings(rendered).map((h) => h.tagName),
    ["H2", "H3"],
  );
});

test("promoteFrontmatterTitle copies a consumed title into the flow as H1", () => {
  const rendered = mystRendered();
  promoteFrontmatterTitle(rendered, rendered);

  const promoted = rendered.querySelectorAll(`h1[${FM_TITLE_ATTR}]`);
  assert.equal(promoted.length, 1);
  assert.equal(promoted[0].textContent, "Title");
  // It leads the flow, before the hidden frontmatter block.
  assert.equal(rendered.firstElementChild, promoted[0]);
  assert.deepEqual(
    contentHeadings(rendered).map((h) => h.tagName),
    ["H1", "H2", "H3"],
  );
});

test("promoteFrontmatterTitle is idempotent across passes", () => {
  const rendered = mystRendered();
  promoteFrontmatterTitle(rendered, rendered);
  promoteFrontmatterTitle(rendered, rendered);
  assert.equal(rendered.querySelectorAll(`[${FM_TITLE_ATTR}]`).length, 1);
});

test("promoteFrontmatterTitle leaves a title already in the flow alone", () => {
  const rendered = document.createElement("div");
  rendered.innerHTML =
    '<div class="myst-fm-block"><h1 class="myst-fm-block-title">Title</h1></div>' +
    "<h1>Title</h1><h2>Section</h2>";
  promoteFrontmatterTitle(rendered, rendered);
  assert.equal(rendered.querySelectorAll(`[${FM_TITLE_ATTR}]`).length, 0);
  assert.deepEqual(
    contentHeadings(rendered).map((h) => h.tagName),
    ["H1", "H2"],
  );
});
