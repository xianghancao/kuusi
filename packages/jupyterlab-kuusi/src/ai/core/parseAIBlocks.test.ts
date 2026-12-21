// Run: npx tsx --test src/ai/core/parseAIBlocks.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAIBlocks } from "./parseAIBlocks";

test("empty / whitespace input yields no blocks", () => {
  assert.deepEqual(parseAIBlocks(""), []);
  assert.deepEqual(parseAIBlocks("   \n\n"), []);
});

test("headings carry depth and clean raw", () => {
  const [h1, h2] = parseAIBlocks("# One\n\n## Two\n");
  assert.equal(h1.type, "heading");
  assert.equal(h1.depth, 1);
  assert.equal(h1.raw, "# One");
  assert.equal(h2.depth, 2);
  assert.equal(h2.raw, "## Two");
});

test("paragraph with inline math stays a single paragraph", () => {
  const blocks = parseAIBlocks("Energy is $E=mc^2$ in text.");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "paragraph");
  assert.equal(blocks[0].raw, "Energy is $E=mc^2$ in text.");
});

test("display math $$...$$ becomes formula_block with raw LaTeX", () => {
  const blocks = parseAIBlocks("$$\nE = mc^2\n$$");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "formula_block");
  assert.equal(blocks[0].raw, "$$\nE = mc^2\n$$");
});

test("fenced code keeps language and full fences in raw", () => {
  const blocks = parseAIBlocks("```python\nprint(1)\n```\n");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "code");
  assert.equal(blocks[0].lang, "python");
  assert.equal(blocks[0].raw, "```python\nprint(1)\n```");
});

test("list and blockquote are single blocks with source raw", () => {
  const list = parseAIBlocks("- a\n- b\n");
  assert.equal(list.length, 1);
  assert.equal(list[0].type, "list");
  assert.equal(list[0].raw, "- a\n- b");

  const bq = parseAIBlocks("> quoted\n");
  assert.equal(bq[0].type, "blockquote");
  assert.equal(bq[0].raw, "> quoted");
});

test("mixed document preserves order and types", () => {
  const md = "# Title\n\nIntro.\n\n$$\nx+y\n$$\n\n```js\nf()\n```\n\n- one\n\n> note";
  const types = parseAIBlocks(md).map((b) => b.type);
  assert.deepEqual(types, [
    "heading",
    "paragraph",
    "formula_block",
    "code",
    "list",
    "blockquote",
  ]);
});

test("every block's raw is a non-empty substring of the source (insertable)", () => {
  const md = "# H\n\npara\n\n```py\nx=1\n```";
  for (const b of parseAIBlocks(md)) {
    assert.ok(b.raw.length > 0);
    assert.ok(md.includes(b.raw), `raw not found verbatim in source: ${JSON.stringify(b.raw)}`);
  }
});

test("partial stream: unterminated fence still yields a block, no throw", () => {
  const blocks = parseAIBlocks("```python\nprint(1)\n");
  assert.ok(blocks.length >= 1);
  // whatever marked calls it, the arrived source must be preserved for live render
  assert.ok(blocks.some((b) => b.raw.includes("print(1)")));
});

test("a display formula with a blank line inside stays one block", () => {
  const src =
    "$$\n\\boldsymbol{\\beta}_{it}\n=\n\nH_{XX,t}^{-1}H_{Xi,t}\n$$";
  const blocks = parseAIBlocks(src);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "formula_block");
  // The blank line inside the formula is dropped (LaTeX does not allow it).
  assert.equal(
    blocks[0].raw,
    "$$\n\\boldsymbol{\\beta}_{it}\n=\nH_{XX,t}^{-1}H_{Xi,t}\n$$",
  );
});

test("a formula line followed by = is not split off as a heading", () => {
  const blocks = parseAIBlocks("$$\na\n=\nb\n$$");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "formula_block");
});

test("text around a split formula keeps its own blocks", () => {
  const blocks = parseAIBlocks(
    "Then beta is:\n\n$$\na =\n\nb\n$$\n\nDone.",
  );
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["paragraph", "formula_block", "paragraph"],
  );
  assert.equal(blocks[1].raw, "$$\na =\nb\n$$");
});

test("an unclosed $$ while streaming holds the rest in one block", () => {
  const blocks = parseAIBlocks("Before.\n\n$$\na =\n\nb");
  assert.equal(blocks.length, 2);
  assert.equal(blocks[1].raw, "$$\na =\n\nb");
});

test("two formulas are not merged into each other", () => {
  const blocks = parseAIBlocks("$$\na\n$$\n\n$$\nb\n$$");
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["formula_block", "formula_block"],
  );
});

test("a fenced code block with a $$ line is not treated as math", () => {
  const blocks = parseAIBlocks("```\n$$\n```\n\nafter");
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["code", "paragraph"],
  );
});
