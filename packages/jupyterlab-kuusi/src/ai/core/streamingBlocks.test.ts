// Run: npx tsx --test src/ai/core/streamingBlocks.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { StreamingBlocks } from "./streamingBlocks";

test("accumulates deltas and reflects them in blocks", () => {
  const sb = new StreamingBlocks();
  sb.append("# Title\n\n");
  sb.append("Some ");
  sb.append("text.");
  assert.equal(sb.text, "# Title\n\nSome text.");
  const types = sb.blocks.map((b) => b.type);
  assert.deepEqual(types, ["heading", "paragraph"]);
  assert.equal(sb.blocks[1].raw, "Some text.");
});

test("reset clears the turn", () => {
  const sb = new StreamingBlocks();
  sb.append("hello");
  sb.reset();
  assert.equal(sb.text, "");
  assert.deepEqual(sb.blocks, []);
});

test("mid-stream fence becomes a code block once closed", () => {
  const sb = new StreamingBlocks();
  sb.append("```python\n");
  sb.append("print(1)\n");
  assert.ok(sb.blocks.some((b) => b.raw.includes("print(1)")));
  sb.append("```");
  const code = sb.blocks.find((b) => b.type === "code");
  assert.ok(code);
  assert.equal(code?.lang, "python");
});
