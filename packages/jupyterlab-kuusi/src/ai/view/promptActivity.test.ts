import assert from "node:assert/strict";
import test from "node:test";

import {
  buildBars,
  buildCalendar,
  countByDay,
  dayKey,
  levelFor,
} from "./promptActivity";

// Thursday 17 Dec 2026, local time.
const today = new Date(2026, 11, 17, 15, 30);
const at = (y: number, m: number, d: number, h = 12): number =>
  new Date(y, m - 1, d, h).getTime() / 1000;

test("countByDay buckets seconds and milliseconds by local day", () => {
  const counts = countByDay([
    at(2026, 12, 17, 1),
    at(2026, 12, 17, 23),
    at(2026, 12, 16) * 1000,
    Number.NaN,
  ]);
  assert.equal(counts.get("2026-12-17"), 2);
  assert.equal(counts.get("2026-12-16"), 1);
  assert.equal(counts.size, 2);
});

test("levelFor is 0 for none and spreads 1..4 up to the busiest day", () => {
  assert.equal(levelFor(0, 8), 0);
  assert.equal(levelFor(1, 1), 4);
  assert.equal(levelFor(1, 8), 1);
  assert.equal(levelFor(4, 8), 2);
  assert.equal(levelFor(8, 8), 4);
});

test("buildCalendar ends on today's week, Monday first, future days empty", () => {
  const counts = countByDay([at(2026, 12, 17), at(2026, 12, 14)]);
  const weeks = buildCalendar(counts, today, 3);
  assert.equal(weeks.length, 3);
  assert.ok(weeks.every((week) => week.length === 7));
  const last = weeks[2]!;
  assert.equal(last[0]!.key, "2026-12-14"); // Monday
  assert.equal(last[0]!.count, 1);
  assert.equal(last[3]!.key, "2026-12-17"); // Thursday = today
  assert.equal(last[3]!.count, 1);
  assert.equal(last[3]!.future, false);
  assert.equal(last[4]!.future, true);
  assert.equal(weeks[0]![0]!.key, "2026-11-30");
});

test("buildBars lists the last days oldest first", () => {
  const bars = buildBars(countByDay([at(2026, 12, 16)]), today, 3);
  assert.deepEqual(
    bars.map((bar) => [bar.key, bar.count]),
    [
      ["2026-12-15", 0],
      ["2026-12-16", 1],
      ["2026-12-17", 0],
    ],
  );
  assert.equal(dayKey(today), "2026-12-17");
});
