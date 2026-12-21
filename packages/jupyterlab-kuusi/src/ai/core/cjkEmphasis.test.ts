// Run: npx tsx --test src/ai/core/cjkEmphasis.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { fixCjkEmphasis } from "./cjkEmphasis";

test("bold closed by a full-width paren and followed by text is repaired", () => {
  assert.equal(
    fixCjkEmphasis("**Credit portfolio（信贷组合）**可以理解为集合。"),
    "<strong>Credit portfolio（信贷组合）</strong>可以理解为集合。",
  );
});

test("bold opened right after a letter, starting with punctuation, is repaired", () => {
  assert.equal(fixCjkEmphasis("这是**（重点）**内容"), "这是<strong>（重点）</strong>内容");
});

test("ordinary bold is left for the Markdown renderer", () => {
  assert.equal(fixCjkEmphasis("**bold** text"), "**bold** text");
  assert.equal(fixCjkEmphasis("**信贷组合**可以"), "**信贷组合**可以");
  assert.equal(fixCjkEmphasis("**（注）** 后面有空格"), "**（注）** 后面有空格");
});

test("code and math are never touched", () => {
  const code = "`**a（b）**c`";
  assert.equal(fixCjkEmphasis(code), code);
  const fence = "```\n**a（b）**c\n```";
  assert.equal(fixCjkEmphasis(fence), fence);
  const math = "$**a（b）**c$";
  assert.equal(fixCjkEmphasis(math), math);
});
