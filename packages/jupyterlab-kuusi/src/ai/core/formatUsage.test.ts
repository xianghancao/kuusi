// Run: npx tsx --test src/ai/core/formatUsage.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { contextUsage, formatUsage } from "./formatUsage";

test("window occupancy + compact tokens", () => {
  assert.equal(formatUsage(23542, 200000), "context 12% · 23.5k tok");
  assert.equal(formatUsage(500, 200000), "context 0% · 500 tok");
});

test("adds cost when present", () => {
  assert.equal(
    formatUsage(1000, 200000, { amount: 0.03, currency: "USD" }),
    "context 1% · 1.0k tok · $0.030",
  );
  assert.equal(
    formatUsage(1000, 200000, { amount: 12.5, currency: "EUR" }),
    "context 1% · 1.0k tok · EUR 12.50",
  );
});

test("omits parts that are absent or zero", () => {
  assert.equal(formatUsage(), "");
  assert.equal(formatUsage(0, 0), "");
  assert.equal(formatUsage(undefined, undefined, { amount: 0.5 }), "$0.500");
  assert.equal(formatUsage(100), "100 tok"); // no size -> no context %
});

test("contextUsage reports the percentage, or null without a window size", () => {
  assert.deepEqual(contextUsage(24000, 200000), {
    percent: 12,
    detail: "Context 24.0k / 200.0k (12%)",
  });
  assert.equal(contextUsage(24000, 0), null);
  assert.equal(contextUsage(undefined, 200000), null);
});
