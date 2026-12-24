import assert from "node:assert/strict";
import { it } from "node:test";

import { textSplice } from "./textSplice";

it("rebuilds the target and never splits a surrogate pair", () => {
  const alphabet = ["a", "b", "\n", "中", "🌲", "🌳"];
  let seed = 1;
  const random = (n: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const text = (n: number): string =>
    Array.from({ length: random(n) }, () => alphabet[random(6)]).join("");

  for (let i = 0; i < 5000; i += 1) {
    const [head, a, b, tail] = [text(5), text(4), text(4), text(5)];
    const before = head + a + tail;
    const after = head + b + tail;
    const splice = textSplice(before, after);

    if (!splice) {
      assert.equal(before, after);
      continue;
    }
    assert.equal(
      before.slice(0, splice.start) + splice.text + before.slice(splice.end),
      after,
    );
    assert.doesNotThrow(() => encodeURIComponent(splice.text));
  }
});
