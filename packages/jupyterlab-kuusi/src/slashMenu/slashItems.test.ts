import assert from "node:assert/strict";
import test from "node:test";

import {
  filterSlashItems,
  findSlashTrigger,
  SLASH_ITEMS,
} from "./slashItems";

test("an empty query lists every item", () => {
  assert.equal(filterSlashItems("").length, SLASH_ITEMS.length);
});

test("a query narrows by label and keyword", () => {
  assert.deepEqual(
    filterSlashItems("todo").map((i) => i.id),
    ["todo"],
  );
  assert.ok(filterSlashItems("latex").some((i) => i.id === "math-display"));
  assert.deepEqual(filterSlashItems("zzzz"), []);
});

test("every typed word has to match", () => {
  assert.deepEqual(
    filterSlashItems("head 2").map((i) => i.id),
    ["h2"],
  );
});

test("the query also matches the translated label", () => {
  const zh = (label: string) => (label === "Table" ? "表格" : label);
  assert.deepEqual(
    filterSlashItems("表格", zh).map((i) => i.id),
    ["table"],
  );
});

test("a slash at the start of a line opens the menu", () => {
  assert.deepEqual(findSlashTrigger("/", 1), { from: 0, query: "" });
  assert.deepEqual(findSlashTrigger("intro\n/he", 9), { from: 6, query: "he" });
  assert.deepEqual(findSlashTrigger("  /h", 4), { from: 2, query: "h" });
});

test("a slash inside text does not open the menu", () => {
  assert.equal(findSlashTrigger("and/or", 6), null);
  assert.equal(findSlashTrigger("a path /usr/bin", 15), null);
  assert.equal(findSlashTrigger("/usr/bin", 8), null);
});

test("no menu inside a fenced code block", () => {
  const doc = "```\n/";
  assert.equal(findSlashTrigger(doc, doc.length), null);
  const closed = "```\ncode\n```\n/";
  assert.deepEqual(findSlashTrigger(closed, closed.length), {
    from: closed.length - 1,
    query: "",
  });
});

test("every item builds text with its caret inside it", () => {
  for (const it of SLASH_ITEMS) {
    const { text, caret, caretEnd } = it.build();
    assert.ok(caret >= 0 && caret <= text.length, it.id);
    if (caretEnd !== undefined) {
      assert.ok(caretEnd >= caret && caretEnd <= text.length, it.id);
    }
  }
});
