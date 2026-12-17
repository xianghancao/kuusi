import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  currentOutlineRow,
  depthForButton,
  foldableOutline,
  headingAtPosition,
  outlineAncestors,
  outlineNumbers,
  outlineParents,
  visibleOutline,
  type OutlineEntry,
} from "./outlineModel";

const e = (level: number, title = `h${level}`): OutlineEntry => ({ title, level });

// 0:H1 1:H2 2:H3 3:H2 4:H1 5:H2
const doc = [e(1, "Intro"), e(2, "Setup"), e(3, "Install"), e(2, "Usage"), e(1, "API"), e(2, "Setup 2")];

describe("depthForButton", () => {
  it("makes the last button mean H4 and deeper", () => {
    assert.equal(depthForButton(2), 2);
    assert.equal(depthForButton(4), 6);
  });
});

describe("outlineNumbers", () => {
  it("numbers by hierarchy", () => {
    assert.deepEqual(outlineNumbers(doc), ["1", "1.1", "1.1.1", "1.2", "2", "2.1"]);
  });

  it("does not give a skipped level a component", () => {
    assert.deepEqual(outlineNumbers([e(1), e(3), e(3)]), ["1", "1.1", "1.2"]);
  });

  it("counts from the shallowest level present", () => {
    assert.deepEqual(outlineNumbers([e(2), e(3), e(2)]), ["1", "1.1", "2"]);
  });
});

describe("outlineParents / outlineAncestors", () => {
  it("finds the nearest shallower heading", () => {
    assert.deepEqual(outlineParents(doc), [null, 0, 1, 0, null, 4]);
    assert.deepEqual(outlineAncestors(doc, 2), [1, 0]);
    assert.deepEqual(outlineAncestors(doc, 4), []);
  });
});

describe("visibleOutline", () => {
  const view = (over: Partial<Parameters<typeof visibleOutline>[1]> = {}) => ({
    maxLevel: 6,
    collapsed: new Set<number>(),
    query: "",
    ...over,
  });

  it("applies the depth filter", () => {
    assert.deepEqual(visibleOutline(doc, view({ maxLevel: 2 })), [0, 1, 3, 4, 5]);
  });

  it("hides the subtree of a collapsed heading only", () => {
    assert.deepEqual(visibleOutline(doc, view({ collapsed: new Set([0]) })), [0, 4, 5]);
    assert.deepEqual(visibleOutline(doc, view({ collapsed: new Set([1]) })), [0, 1, 3, 4, 5]);
  });

  it("ignores a collapse flag on a heading with nothing to hide", () => {
    assert.deepEqual(visibleOutline(doc, view({ maxLevel: 1, collapsed: new Set([0]) })), [0, 4]);
  });

  it("searches across depth and collapse, matching case-insensitively", () => {
    assert.deepEqual(
      visibleOutline(doc, view({ maxLevel: 1, collapsed: new Set([0]), query: "SETUP" })),
      [1, 5],
    );
    assert.deepEqual(visibleOutline(doc, view({ query: "zzz" })), []);
  });
});

describe("foldableOutline", () => {
  it("lists headings that have a child under the depth filter", () => {
    assert.deepEqual(foldableOutline(doc, 6), [0, 1, 4]);
    assert.deepEqual(foldableOutline(doc, 2), [0, 4]);
  });
});

describe("currentOutlineRow", () => {
  it("is the heading itself when shown", () => {
    assert.equal(currentOutlineRow(doc, 3, 2), 3);
  });

  it("falls back to the nearest shown ancestor", () => {
    assert.equal(currentOutlineRow(doc, 2, 2), 1);
    assert.equal(currentOutlineRow(doc, 2, 1), 0);
  });

  it("is null above the first heading", () => {
    assert.equal(currentOutlineRow(doc, null, 6), null);
  });
});

describe("headingAtPosition", () => {
  it("is the last heading starting at or before the position", () => {
    assert.equal(headingAtPosition([2, 10, 20], 10), 1);
    assert.equal(headingAtPosition([2, 10, 20], 19), 1);
    assert.equal(headingAtPosition([2, 10, 20], 99), 2);
  });

  it("is null above the first heading", () => {
    assert.equal(headingAtPosition([2, 10], 0), null);
    assert.equal(headingAtPosition([], 5), null);
  });
});
