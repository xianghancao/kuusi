const assert = require("node:assert/strict");
const { test } = require("node:test");
const { splice, position, toLF, placeBlock } = require("./sync.js");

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

test("a block goes beside what the cursor is in, not into it", () => {
  const put = (source, line) => {
    const { start, text } = placeBlock(source, line, "NEW\n");
    return source.slice(0, start) + text + source.slice(start);
  };
  assert.equal(put("", 0), "NEW\n");
  assert.equal(put("a", 0), "a\n\nNEW\n");
  assert.equal(put("a\n", 0), "a\n\nNEW\n");
  assert.equal(put("a\n", 1), "a\n\nNEW\n");
  assert.equal(put("a\n\nb\n", 0), "a\n\nNEW\n\nb\n");
  assert.equal(put("a\n\nb\n", 1), "a\n\nNEW\n\nb\n");
  assert.equal(put("one\ntwo\n\nb", 0), "one\ntwo\n\nNEW\n\nb");
  assert.equal(put("|a|\n|-|\n|1|\n\nb", 1), "|a|\n|-|\n|1|\n\nNEW\n\nb");
  assert.equal(put("```py\nx\n\ny\n```\n\nb", 1), "```py\nx\n\ny\n```\n\nNEW\n\nb");
  assert.equal(put("~~~~\n~~~\n\n~~~~\nb", 0), "~~~~\n~~~\n\n~~~~\nb\n\nNEW\n");
  assert.equal(put("$$\nx\n\ny\n$$\n\nb", 0), "$$\nx\n\ny\n$$\n\nNEW\n\nb");
  assert.equal(put("$$ x $$\n\nb", 0), "$$ x $$\n\nNEW\n\nb");
  assert.equal(put("---\nt: 1\n\nu: 2\n---\n\n# T", 0), "---\nt: 1\n\nu: 2\n---\n\nNEW\n\n# T");
  assert.equal(put("```\nnever closed", 0), "```\nnever closed\n\nNEW\n");
});
