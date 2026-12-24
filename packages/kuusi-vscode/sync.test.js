const assert = require("node:assert/strict");
const { test } = require("node:test");
const { splice, position, toLF } = require("./sync.js");

const apply = (text, s) => (s ? text.slice(0, s.start) + s.text + text.slice(s.end) : text);

test("splice rebuilds the target for random edits", () => {
  const alphabet = ["a", "b", "\n", "中", "🌲", "🌳"];
  const pick = (n) => Array.from({ length: n }, () => alphabet[Math.floor(Math.random() * 6)]).join("");
  for (let i = 0; i < 5000; i++) {
    const [head, a, b, tail] = [pick(4), pick(3), pick(3), pick(4)];
    const s = splice(head + a + tail, head + b + tail);
    assert.equal(apply(head + a + tail, s), head + b + tail);
    if (s) assert.ok(s.text.isWellFormed(), "splits no surrogate pair");
  }
});

test("equal text needs no edit", () => assert.equal(splice("x", "x"), null));

test("position counts lines and columns", () => {
  assert.deepEqual(position("ab\ncd\n", 0), { line: 0, character: 0 });
  assert.deepEqual(position("ab\ncd\n", 2), { line: 0, character: 2 });
  assert.deepEqual(position("ab\ncd\n", 3), { line: 1, character: 0 });
  assert.deepEqual(position("ab\ncd\n", 6), { line: 2, character: 0 });
  assert.equal(toLF("a\r\nb"), "a\nb");
});
