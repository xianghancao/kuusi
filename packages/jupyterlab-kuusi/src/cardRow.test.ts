import assert from "node:assert/strict";
import test from "node:test";

import {
  effectiveCardsPerRow,
  isCardsPerRow,
  pageRowStart,
  rowCounterLabel,
} from "./cardRow";

test("only 1, 3, 4 and 5 are row sizes", () => {
  assert.equal(isCardsPerRow(1), true);
  assert.equal(isCardsPerRow(5), true);
  assert.equal(isCardsPerRow(2), false);
  assert.equal(isCardsPerRow("3"), false);
});

test("a narrow pane shows fewer cards than asked, never fewer than one", () => {
  assert.equal(effectiveCardsPerRow(1, 2000), 1);
  assert.equal(effectiveCardsPerRow(5, 2000), 5);
  assert.equal(effectiveCardsPerRow(5, 600), 3);
  assert.equal(effectiveCardsPerRow(5, 100), 1);
});

test("paging moves a whole row and wraps at both ends", () => {
  assert.deepEqual(pageRowStart(0, 1, 3, 10), { start: 3, wrapped: false });
  assert.deepEqual(pageRowStart(9, 1, 3, 10), { start: 0, wrapped: true });
  assert.deepEqual(pageRowStart(0, -1, 3, 10), { start: 9, wrapped: true });
  assert.deepEqual(pageRowStart(3, -1, 3, 10), { start: 0, wrapped: false });
  assert.deepEqual(pageRowStart(0, 1, 3, 0), { start: 0, wrapped: false });
});

test("the counter shows the range on screen", () => {
  assert.equal(rowCounterLabel(0, 4, 10), "1–4 / 10");
  assert.equal(rowCounterLabel(8, 4, 10), "9–10 / 10");
  assert.equal(rowCounterLabel(9, 4, 10), "10 / 10");
  assert.equal(rowCounterLabel(0, 4, 0), "—");
});
