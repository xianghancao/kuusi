import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  normalizeEnabledRenderViews,
  normalizeRenderViewOrder,
} from "./renderViewOrder";

describe("render view order", () => {
  it("keeps known ids once and appends missing ones", () => {
    assert.deepEqual(normalizeRenderViewOrder(["slides", "book", "slides", "x"]), [
      "slides",
      "book",
      "article",
      "mindmap",
      "card",
      "cells",
    ]);
  });

  it("falls back to the default order for junk", () => {
    assert.deepEqual(normalizeRenderViewOrder(null), [
      "article",
      "mindmap",
      "slides",
      "card",
      "book",
      "cells",
    ]);
  });

  it("never leaves the switcher empty", () => {
    assert.deepEqual(normalizeEnabledRenderViews([]), ["article", "mindmap", "slides", "card"]);
    assert.deepEqual(normalizeEnabledRenderViews(["slides"]), ["slides"]);
    assert.deepEqual(normalizeEnabledRenderViews("nope"), ["article", "mindmap", "slides", "card"]);
  });
});
